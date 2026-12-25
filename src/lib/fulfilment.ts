/**
 * Exécution des commandes : transmission aux fournisseurs et suivi.
 *
 * C'est la mécanique centrale du portail. Elle applique les règles du
 * cahier des charges § 5.1 : une commande encaissée mais non confirmée ne
 * reste jamais en suspens — au bout de 48 h sans réponse du fournisseur,
 * elle bascule en « sans réponse » et doit être annulée et remboursée.
 */

import type { OrderStatus, SupplierOrderStatus } from "@prisma/client";
import { audit } from "./auth";
import { prisma } from "./db";
import { connectorFor } from "./suppliers/registry";
import { SupplierError } from "./suppliers/types";

/** Délai au-delà duquel le silence d'un fournisseur devient un problème. */
export const NO_RESPONSE_HOURS = 48;

type ActionResult = { ok: true; message: string } | { ok: false; message: string };

/**
 * Transmet une sous-commande à son fournisseur.
 *
 * Pour un fournisseur avec API (CJ), la commande part réellement. Pour un
 * vendeur manuel, « transmettre » revient à le notifier : c'est lui qui
 * confirmera depuis son back-office.
 */
export async function transmitSupplierOrder(
  supplierOrderId: string,
  actorId: string | null,
): Promise<ActionResult> {
  const supplierOrder = await prisma.supplierOrder.findUnique({
    where: { id: supplierOrderId },
    include: {
      supplier: true,
      items: true,
      order: { include: { address: true } },
    },
  });
  if (!supplierOrder) return { ok: false, message: "Sous-commande introuvable." };
  if (supplierOrder.status !== "PENDING") {
    return { ok: false, message: "Cette sous-commande a déjà été transmise." };
  }
  const address = supplierOrder.order.address;
  if (!address) {
    return { ok: false, message: "Adresse de livraison manquante." };
  }

  try {
    const connector = await connectorFor(supplierOrder.supplierId);
    const placed = await connector.placeOrder({
      reference: `${supplierOrder.order.number}-${supplierOrder.supplier.slug}`,
      destination: {
        country: address.country,
        city: address.city,
        line1: address.line1,
        line2: address.line2 ?? undefined,
        postalCode: address.postalCode ?? undefined,
        fullName: address.fullName,
        phone: address.phone,
      },
      lines: supplierOrder.items.map((item) => ({
        sku: item.sku,
        quantity: item.quantity,
      })),
      note: "Expédition en marque blanche — ne pas inclure de facture fournisseur.",
    });

    await prisma.supplierOrder.update({
      where: { id: supplierOrder.id },
      data: {
        status: "SENT",
        externalRef: placed.externalRef,
        sentAt: new Date(),
        failureReason: null,
        awaitingSupplierPayment: placed.requiresPayment ?? false,
        attempts: { increment: 1 },
      },
    });
    await audit(actorId, "supplier_order.transmit", "SupplierOrder", supplierOrder.id);
    await recomputeOrderStatus(supplierOrder.orderId);

    return {
      ok: true,
      message: placed.requiresPayment
        ? `Transmise (${placed.externalRef}). Attention : ${supplierOrder.supplier.name} crée la commande impayée, elle doit être réglée depuis le solde du compte pour partir en préparation.`
        : `Transmise à ${supplierOrder.supplier.name} (${placed.externalRef}).`,
    };
  } catch (error) {
    const message =
      error instanceof SupplierError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Erreur inconnue";
    await prisma.supplierOrder.update({
      where: { id: supplierOrder.id },
      data: { failureReason: message, attempts: { increment: 1 } },
    });
    return { ok: false, message: `Transmission impossible : ${message}` };
  }
}

export async function setSupplierOrderStatus(
  supplierOrderId: string,
  status: SupplierOrderStatus,
  actorId: string | null,
  extra: { reason?: string; carrier?: string; trackingNumber?: string } = {},
): Promise<ActionResult> {
  const supplierOrder = await prisma.supplierOrder.findUnique({
    where: { id: supplierOrderId },
  });
  if (!supplierOrder) return { ok: false, message: "Sous-commande introuvable." };

  const now = new Date();
  await prisma.supplierOrder.update({
    where: { id: supplierOrderId },
    data: {
      status,
      failureReason: extra.reason ?? supplierOrder.failureReason,
      carrier: extra.carrier ?? supplierOrder.carrier,
      trackingNumber: extra.trackingNumber ?? supplierOrder.trackingNumber,
      confirmedAt: status === "CONFIRMED" ? now : supplierOrder.confirmedAt,
      // Le fournisseur ne confirme que ce qu'il a été payé : la relance de
      // règlement n'a plus lieu d'être.
      awaitingSupplierPayment:
        status === "CONFIRMED" || status === "SHIPPED" || status === "DELIVERED"
          ? false
          : supplierOrder.awaitingSupplierPayment,
      shippedAt: status === "SHIPPED" ? now : supplierOrder.shippedAt,
      deliveredAt: status === "DELIVERED" ? now : supplierOrder.deliveredAt,
    },
  });

  await audit(
    actorId,
    "supplier_order.status",
    "SupplierOrder",
    supplierOrderId,
    { status: supplierOrder.status },
    { status },
  );
  await recomputeOrderStatus(supplierOrder.orderId);

  return { ok: true, message: `Statut mis à jour : ${STATUS_LABELS[status]}.` };
}

/**
 * Relit le statut d'une sous-commande chez le fournisseur.
 *
 * Un fournisseur qui expose une API dit lui-même où en est le colis : aller
 * le lire évite de recopier à la main un numéro de suivi, et de laisser un
 * client sans nouvelle parce que personne n'a pensé à regarder.
 */
export async function refreshSupplierOrderStatus(
  supplierOrderId: string,
  actorId: string | null,
): Promise<ActionResult> {
  const supplierOrder = await prisma.supplierOrder.findUnique({
    where: { id: supplierOrderId },
    include: { supplier: true },
  });
  if (!supplierOrder) return { ok: false, message: "Sous-commande introuvable." };
  if (!supplierOrder.externalRef) {
    return { ok: false, message: "Cette sous-commande n'a pas encore été transmise." };
  }

  try {
    const connector = await connectorFor(supplierOrder.supplierId);
    if (!connector.capabilities.orderApi) {
      return {
        ok: false,
        message: `${supplierOrder.supplier.name} n'a pas d'API de suivi : le statut se saisit à la main.`,
      };
    }

    const remote = await connector.getOrderStatus(supplierOrder.externalRef);
    if (remote.status === supplierOrder.status && !remote.trackingNumber) {
      return { ok: true, message: `Aucun changement : ${STATUS_LABELS[remote.status]}.` };
    }

    await setSupplierOrderStatus(supplierOrderId, remote.status, actorId, {
      carrier: remote.carrier,
      trackingNumber: remote.trackingNumber,
    });
    return {
      ok: true,
      message: `Relevé chez ${supplierOrder.supplier.name} : ${STATUS_LABELS[remote.status]}${
        remote.trackingNumber ? `, suivi ${remote.trackingNumber}` : ""
      }.`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `Relevé impossible : ${message}` };
  }
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "En attente de paiement",
  PAID: "Payée",
  PROCESSING: "En cours de traitement",
  PARTIALLY_SHIPPED: "Partiellement expédiée",
  SHIPPED: "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
  REFUNDED: "Remboursée",
  ABANDONED: "Abandonnée",
};

export const STATUS_LABELS: Record<SupplierOrderStatus, string> = {
  PENDING: "À transmettre",
  SENT: "Transmise",
  CONFIRMED: "Confirmée",
  REJECTED: "Refusée",
  NO_RESPONSE: "Sans réponse",
  SHIPPED: "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
  REFUNDED: "Remboursée",
};

/**
 * Statut de la commande client, déduit de ses sous-commandes : dans un panier
 * multi-fournisseurs, une partie peut être livrée pendant qu'une autre est
 * remboursée.
 */
/**
 * Statut client déduit de celui des sous-commandes.
 *
 * Une commande peut être servie par plusieurs fournisseurs : tant qu'un seul
 * colis est parti, le client doit lire « partiellement expédiée » et non
 * « expédiée », sinon il attend un colis qui n'existe pas encore.
 */
export function deriveOrderStatus(
  current: OrderStatus,
  statuses: SupplierOrderStatus[],
): OrderStatus {
  const every = (...values: SupplierOrderStatus[]) =>
    statuses.length > 0 && statuses.every((status) => values.includes(status));
  const some = (...values: SupplierOrderStatus[]) =>
    statuses.some((status) => values.includes(status));

  if (every("DELIVERED")) return "DELIVERED";
  if (every("SHIPPED", "DELIVERED")) return "SHIPPED";
  if (some("SHIPPED", "DELIVERED")) return "PARTIALLY_SHIPPED";
  if (every("CANCELLED", "REJECTED", "NO_RESPONSE", "REFUNDED")) return "CANCELLED";
  if (some("SENT", "CONFIRMED") && (current === "PAID" || current === "AWAITING_PAYMENT"))
    return "PROCESSING";
  return current;
}

export async function recomputeOrderStatus(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { supplierOrders: true },
  });
  if (!order) return;

  const next = deriveOrderStatus(
    order.status,
    order.supplierOrders.map((supplierOrder) => supplierOrder.status),
  );
  if (next !== order.status) {
    await prisma.order.update({ where: { id: orderId }, data: { status: next } });
  }
}

/**
 * Sous-commandes transmises depuis plus de 48 h sans confirmation.
 * Ce sont elles qui coûtent cher : l'argent est encaissé, le client attend,
 * et personne ne sait si la pièce partira.
 */
export async function staleSupplierOrders() {
  const limit = new Date(Date.now() - NO_RESPONSE_HOURS * 3_600_000);
  return prisma.supplierOrder.findMany({
    where: { status: "SENT", sentAt: { lt: limit } },
    include: { supplier: true, order: true },
    orderBy: { sentAt: "asc" },
  });
}

/** Bascule en « sans réponse » tout ce qui dépasse le délai. */
export async function flagStaleSupplierOrders(actorId: string | null): Promise<number> {
  const stale = await staleSupplierOrders();
  for (const supplierOrder of stale) {
    await setSupplierOrderStatus(supplierOrder.id, "NO_RESPONSE", actorId, {
      reason: `Aucune réponse du fournisseur sous ${NO_RESPONSE_HOURS} h`,
    });
  }
  return stale.length;
}

export async function markOrderPaid(
  orderId: string,
  actorId: string | null,
): Promise<ActionResult> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return { ok: false, message: "Commande introuvable." };
  if (order.status !== "AWAITING_PAYMENT") {
    return { ok: false, message: "Cette commande n'est pas en attente de paiement." };
  }

  await prisma.$transaction([
    prisma.order.update({ where: { id: orderId }, data: { status: "PAID" } }),
    // Phase 1 : le règlement se fait hors ligne. Le paiement est tout de même
    // enregistré, pour que la commande reste traçable quand Lengo Pay prendra
    // le relais.
    prisma.payment.create({
      data: {
        orderId,
        provider: "MANUAL",
        method: "hors ligne",
        status: "CAPTURED",
        amountMinor: order.totalMinor,
        currency: order.currency,
      },
    }),
  ]);
  await audit(actorId, "order.paid", "Order", orderId);
  return { ok: true, message: "Commande marquée comme payée." };
}
