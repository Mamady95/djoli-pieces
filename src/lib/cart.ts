/**
 * Panier.
 *
 * Deux principes :
 *  - le prix est figé à l'ajout, puis revérifié avant la commande : le prix
 *    fournisseur peut bouger entre les deux ;
 *  - la disponibilité est vérifiée auprès du fournisseur quand son connecteur
 *    sait le faire, et seulement à défaut sur la quantité en base.
 */

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { loadPricingContext, priceOffer } from "./catalog";
import { prisma } from "./db";
import { formatMoney } from "./money";
import { connectorFor } from "./suppliers/registry";
import type { Destination } from "./destinations";

export const CART_COOKIE = "djoli_cart";

export type CartLine = {
  itemId: string;
  offerId: string;
  productId: string;
  slug: string;
  name: string;
  reference: string;
  sku: string;
  variantLabel: string | null;
  supplierId: string;
  supplierName: string;
  quantity: number;
  unitMinor: number;
  lineMinor: number;
  currency: string;
  /** Prix recalculé maintenant : s'il diffère, on le signale avant de valider. */
  currentUnitMinor: number | null;
  stock: number;
  leadTimeMinDays: number;
  leadTimeMaxDays: number;
};

export type CartView = {
  id: string;
  country: string;
  currency: string;
  lines: CartLine[];
  /** Regroupement par fournisseur : chaque groupe deviendra une sous-commande. */
  groups: Array<{
    supplierId: string;
    supplierName: string;
    lines: CartLine[];
    subtotalMinor: number;
    leadTimeMinDays: number;
    leadTimeMaxDays: number;
  }>;
  totalMinor: number;
  itemCount: number;
  priceChanges: Array<{ name: string; from: number; to: number }>;
};

async function cartToken(create: boolean): Promise<string | null> {
  const store = await cookies();
  const existing = store.get(CART_COOKIE)?.value;
  if (existing) return existing;
  if (!create) return null;
  const token = randomUUID();
  store.set(CART_COOKIE, token, {
    maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
    path: "/",
  });
  return token;
}

export async function getOrCreateCart(destination: Destination) {
  const token = (await cartToken(true))!;
  const existing = await prisma.cart.findUnique({ where: { sessionToken: token } });
  if (existing) {
    // Changer de destination change les fournisseurs disponibles et les prix :
    // le panier suit la destination courante.
    if (existing.country !== destination.country) {
      return prisma.cart.update({
        where: { id: existing.id },
        data: { country: destination.country, currency: destination.currency },
      });
    }
    return existing;
  }
  return prisma.cart.create({
    data: {
      sessionToken: token,
      country: destination.country,
      currency: destination.currency,
    },
  });
}

/**
 * Ajout au panier, avec vérification en temps réel chez le fournisseur.
 * Renvoie un message d'erreur lisible plutôt que de lever : c'est une
 * information pour l'acheteur, pas un bug.
 */
export async function addToCart(
  destination: Destination,
  offerId: string,
  quantity: number,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const offer = await prisma.offer.findUnique({
    where: { id: offerId },
    include: {
      product: true,
      supplier: { include: { zones: { where: { country: destination.country } } } },
    },
  });

  if (!offer || !offer.active) {
    return { ok: false, message: "Cette offre n'est plus disponible." };
  }
  const zone = offer.supplier.zones.find((candidate) => candidate.active);
  if (!zone) {
    return {
      ok: false,
      message: `${offer.supplier.name} ne livre pas en ${destination.name}.`,
    };
  }

  // Vérification auprès du fournisseur. Si son connecteur n'est pas joignable
  // (clé d'API manquante, panne), on retombe sur la quantité en base et la
  // fiche portera la mention « disponibilité à confirmer ».
  let availableStock = offer.stock;
  try {
    const connector = await connectorFor(offer.supplierId);
    if (connector.capabilities.liveQuote) {
      const quote = await connector.getQuote(offer.sku, quantity, destination.country);
      availableStock = quote.stock;
    }
  } catch {
    // Volontairement silencieux côté acheteur : la commande reste possible,
    // la confirmation du fournisseur fera foi.
  }

  if (availableStock < quantity) {
    return {
      ok: false,
      message:
        availableStock > 0
          ? `Il ne reste que ${availableStock} pièce(s) chez ${offer.supplier.name}.`
          : `Cette pièce est épuisée chez ${offer.supplier.name}.`,
    };
  }

  const ctx = await loadPricingContext(destination.country, destination.currency);
  const price = priceOffer(ctx, {
    id: offer.id,
    costMinor: offer.costMinor,
    currency: offer.currency,
    shippingMinor: offer.shippingMinor,
    categoryId: offer.product.categoryId,
    supplierId: offer.supplierId,
    supplierCurrency: offer.supplier.currency,
    supplierDefaultMarginBps: offer.supplier.defaultMarginBps,
    zoneShippingMinor: zone.shippingMinor,
    supplierOriginCountry: offer.supplier.originCountry,
  });
  if (!price) {
    return {
      ok: false,
      message: "Prix indisponible pour cette destination (taux de change manquant).",
    };
  }

  const cart = await getOrCreateCart(destination);
  const existing = await prisma.cartItem.findUnique({
    where: { cartId_offerId: { cartId: cart.id, offerId } },
  });

  if (existing) {
    const total = existing.quantity + quantity;
    if (availableStock < total) {
      return {
        ok: false,
        message: `Vous avez déjà ${existing.quantity} pièce(s) au panier, et le stock est de ${availableStock}.`,
      };
    }
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: total, unitMinor: price.saleMinor, pricedAt: new Date() },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        offerId,
        quantity,
        unitMinor: price.saleMinor,
        currency: price.currency,
      },
    });
  }

  return { ok: true };
}

export async function updateQuantity(itemId: string, quantity: number) {
  if (quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: itemId } });
    return;
  }
  await prisma.cartItem.update({ where: { id: itemId }, data: { quantity } });
}

export async function removeItem(itemId: string) {
  await prisma.cartItem.delete({ where: { id: itemId } });
}

export async function getCart(destination: Destination): Promise<CartView | null> {
  const token = await cartToken(false);
  if (!token) return null;

  const cart = await prisma.cart.findUnique({
    where: { sessionToken: token },
    include: {
      items: {
        include: {
          offer: {
            include: {
              product: true,
              supplier: { include: { zones: { where: { country: destination.country } } } },
            },
          },
        },
        orderBy: { id: "asc" },
      },
    },
  });
  if (!cart || cart.items.length === 0) return null;

  const ctx = await loadPricingContext(destination.country, destination.currency);
  const lines: CartLine[] = [];
  const priceChanges: CartView["priceChanges"] = [];

  for (const item of cart.items) {
    const zone = item.offer.supplier.zones.find((candidate) => candidate.active);
    const price = zone
      ? priceOffer(ctx, {
          id: item.offer.id,
          costMinor: item.offer.costMinor,
          currency: item.offer.currency,
          shippingMinor: item.offer.shippingMinor,
          categoryId: item.offer.product.categoryId,
          supplierId: item.offer.supplierId,
          supplierCurrency: item.offer.supplier.currency,
          supplierDefaultMarginBps: item.offer.supplier.defaultMarginBps,
          zoneShippingMinor: zone.shippingMinor,
          supplierOriginCountry: item.offer.supplier.originCountry,
        })
      : null;

    if (price && price.saleMinor !== item.unitMinor) {
      priceChanges.push({
        name: item.offer.product.name,
        from: item.unitMinor,
        to: price.saleMinor,
      });
    }

    lines.push({
      itemId: item.id,
      offerId: item.offerId,
      productId: item.offer.productId,
      slug: item.offer.product.slug,
      name: item.offer.product.name,
      reference: item.offer.product.reference,
      sku: item.offer.sku,
      variantLabel: item.offer.variantLabel,
      supplierId: item.offer.supplierId,
      supplierName: item.offer.supplier.name,
      quantity: item.quantity,
      unitMinor: item.unitMinor,
      lineMinor: item.unitMinor * item.quantity,
      currency: item.currency,
      currentUnitMinor: price?.saleMinor ?? null,
      stock: item.offer.stock,
      leadTimeMinDays:
        (zone?.leadTimeMinDays ?? 0) + item.offer.supplier.processingDays,
      leadTimeMaxDays:
        (zone?.leadTimeMaxDays ?? 0) + item.offer.supplier.processingDays,
    });
  }

  const bySupplier = new Map<string, CartLine[]>();
  for (const line of lines) {
    const group = bySupplier.get(line.supplierId) ?? [];
    group.push(line);
    bySupplier.set(line.supplierId, group);
  }

  return {
    id: cart.id,
    country: cart.country,
    currency: cart.currency,
    lines,
    groups: [...bySupplier.entries()].map(([supplierId, group]) => ({
      supplierId,
      supplierName: group[0].supplierName,
      lines: group,
      subtotalMinor: group.reduce((sum, line) => sum + line.lineMinor, 0),
      leadTimeMinDays: Math.max(...group.map((line) => line.leadTimeMinDays)),
      leadTimeMaxDays: Math.max(...group.map((line) => line.leadTimeMaxDays)),
    })),
    totalMinor: lines.reduce((sum, line) => sum + line.lineMinor, 0),
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    priceChanges,
  };
}

export function describeLead(min: number, max: number): string {
  if (min === max) return `${min} jours`;
  return `${min}–${max} jours`;
}

export { formatMoney };
