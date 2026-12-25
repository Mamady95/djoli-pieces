/**
 * Création d'une commande à partir du panier.
 *
 * Une commande client se découpe en une sous-commande par fournisseur
 * (cahier des charges § 11.1) : chacune suivra son propre cycle, puisqu'une
 * partie peut être livrée pendant qu'une autre est remboursée.
 *
 * Phase 1 : la commande est créée et transmise sans paiement en ligne. Le
 * statut reste EN ATTENTE DE PAIEMENT, et l'encaissement (Lengo Pay) viendra
 * s'intercaler ici en phase 3 sans changer le reste du flux.
 */

import { prisma } from "./db";
import { getCart } from "./cart";
import type { Destination } from "./destinations";

export type CheckoutInput = {
  fullName: string;
  phone: string;
  city: string;
  line1: string;
  line2?: string;
  postalCode?: string;
  instructions?: string;
  email?: string;
};

function orderNumber(): string {
  const now = new Date();
  const stamp = [
    String(now.getFullYear()).slice(2),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");
  const random = Math.floor(Math.random() * 10_000)
    .toString()
    .padStart(4, "0");
  return `DJP-${stamp}-${random}`;
}

export async function createOrderFromCart(
  destination: Destination,
  input: CheckoutInput,
): Promise<{ ok: true; number: string } | { ok: false; message: string }> {
  const cart = await getCart(destination);
  if (!cart || cart.lines.length === 0) {
    return { ok: false, message: "Votre panier est vide." };
  }

  // Dernière vérification du prix avant d'engager l'acheteur : entre l'ajout
  // au panier et maintenant, le prix fournisseur a pu bouger.
  if (cart.priceChanges.length > 0) {
    return {
      ok: false,
      message:
        "Le prix de certaines pièces a changé depuis l'ajout au panier. Vérifiez le panier avant de valider.",
    };
  }

  const offers = await prisma.offer.findMany({
    where: { id: { in: cart.lines.map((line) => line.offerId) } },
    include: { product: true, supplier: true },
  });

  for (const line of cart.lines) {
    const offer = offers.find((candidate) => candidate.id === line.offerId);
    if (!offer || !offer.active) {
      return { ok: false, message: `« ${line.name} » n'est plus disponible.` };
    }
    if (offer.stock < line.quantity) {
      return {
        ok: false,
        message: `Stock insuffisant pour « ${line.name} » (${offer.stock} restant).`,
      };
    }
  }

  const number = orderNumber();

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        number,
        country: destination.country,
        currency: destination.currency,
        status: "AWAITING_PAYMENT",
        itemsMinor: cart.totalMinor,
        // Le port et la douane sont déjà compris dans le prix des lignes.
        // Ces colonnes servent la transparence, pas un supplément.
        shippingMinor: 0,
        dutyMinor: 0,
        totalMinor: cart.totalMinor,
        address: {
          create: {
            user: {
              connectOrCreate: {
                where: { phone: input.phone },
                create: {
                  phone: input.phone,
                  email: input.email,
                  fullName: input.fullName,
                  country: destination.country,
                  currency: destination.currency,
                },
              },
            },
            fullName: input.fullName,
            phone: input.phone,
            country: destination.country,
            city: input.city,
            line1: input.line1,
            line2: input.line2,
            postalCode: input.postalCode,
            instructions: input.instructions,
          },
        },
      },
    });

    for (const group of cart.groups) {
      const groupOffers = group.lines.map((line) => ({
        line,
        offer: offers.find((candidate) => candidate.id === line.offerId)!,
      }));

      const supplierOrder = await tx.supplierOrder.create({
        data: {
          orderId: order.id,
          supplierId: group.supplierId,
          status: "PENDING",
          costMinor: groupOffers.reduce(
            (sum, entry) => sum + entry.offer.costMinor * entry.line.quantity,
            0,
          ),
          costCurrency: groupOffers[0].offer.currency,
        },
      });

      for (const { line, offer } of groupOffers) {
        await tx.orderItem.create({
          data: {
            orderId: order.id,
            supplierOrderId: supplierOrder.id,
            offerId: offer.id,
            // Dénormalisé : la commande doit rester lisible même si l'offre
            // disparaît du catalogue.
            productName: offer.product.name,
            reference: offer.product.reference,
            sku: offer.sku,
            quantity: line.quantity,
            unitMinor: line.unitMinor,
            currency: line.currency,
            costMinor: offer.costMinor,
            costCurrency: offer.currency,
          },
        });
      }
    }

    // Le panier a fait son office.
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
  });

  return { ok: true, number };
}

export async function getOrderByNumber(number: string) {
  return prisma.order.findUnique({
    where: { number },
    include: {
      address: true,
      items: true,
      supplierOrders: { include: { supplier: true, items: true } },
    },
  });
}
