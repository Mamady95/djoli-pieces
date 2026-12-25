"use server";

import { redirect } from "next/navigation";
import type { SupplierOrderStatus } from "@prisma/client";
import { requireRole, signOut, supplierIdsFor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { setSupplierOrderStatus } from "@/lib/fulfilment";

function back(path: string, result: { ok: boolean; message: string }): never {
  redirect(`${path}?${result.ok ? "msg" : "err"}=${encodeURIComponent(result.message)}`);
}

/** Un vendeur ne touche que ses propres fournisseurs. */
async function ownedSupplierIds(): Promise<{ userId: string; ids: string[] | "ALL" }> {
  const user = await requireRole("VENDOR");
  return { userId: user.id, ids: await supplierIdsFor(user) };
}

function owns(ids: string[] | "ALL", supplierId: string): boolean {
  return ids === "ALL" || ids.includes(supplierId);
}

export async function logoutAction() {
  await signOut();
  redirect("/connexion");
}

export async function updateOrderStatusAction(formData: FormData) {
  const { userId, ids } = await ownedSupplierIds();
  const supplierOrderId = String(formData.get("supplierOrderId") ?? "");
  const status = String(formData.get("status") ?? "") as SupplierOrderStatus;

  const supplierOrder = await prisma.supplierOrder.findUnique({
    where: { id: supplierOrderId },
    select: { supplierId: true },
  });
  if (!supplierOrder || !owns(ids, supplierOrder.supplierId)) {
    back("/vendeur", { ok: false, message: "Commande introuvable." });
  }

  const reason = String(formData.get("reason") ?? "").trim();
  if (status === "REJECTED" && !reason) {
    back("/vendeur", {
      ok: false,
      message: "Indiquez le motif du refus : il est transmis au client.",
    });
  }

  back(
    "/vendeur",
    await setSupplierOrderStatus(supplierOrderId, status, userId, {
      reason: reason || undefined,
      carrier: String(formData.get("carrier") ?? "").trim() || undefined,
      trackingNumber: String(formData.get("trackingNumber") ?? "").trim() || undefined,
    }),
  );
}

export async function updateOfferAction(formData: FormData) {
  const { ids } = await ownedSupplierIds();
  const offerId = String(formData.get("offerId") ?? "");
  const offer = await prisma.offer.findUnique({
    where: { id: offerId },
    select: { supplierId: true },
  });
  if (!offer || !owns(ids, offer.supplierId)) {
    back("/vendeur/pieces", { ok: false, message: "Pièce introuvable." });
  }

  if (formData.get("supprimer") === "1") {
    // On désactive plutôt que de supprimer : l'historique des commandes doit
    // rester lisible.
    await prisma.offer.update({ where: { id: offerId }, data: { active: false } });
    back("/vendeur/pieces", { ok: true, message: "Pièce retirée de la vente." });
  }

  const costMinor = Number.parseInt(String(formData.get("costMinor") ?? ""), 10);
  const stock = Number.parseInt(String(formData.get("stock") ?? ""), 10);
  if (!Number.isFinite(costMinor) || costMinor < 0 || !Number.isFinite(stock) || stock < 0) {
    back("/vendeur/pieces", { ok: false, message: "Prix ou quantité invalide." });
  }

  await prisma.offer.update({
    where: { id: offerId },
    data: {
      costMinor,
      stock,
      active: formData.get("active") === "on",
      stockSyncedAt: new Date(),
      priceSyncedAt: new Date(),
    },
  });
  back("/vendeur/pieces", { ok: true, message: "Pièce mise à jour." });
}

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/**
 * Ajout d'une pièce par un vendeur.
 *
 * Si la référence existe déjà au catalogue, l'offre s'y rattache : c'est ce
 * qui permet à l'acheteur de comparer plusieurs fournisseurs sur la même
 * pièce au lieu de voir deux fiches jumelles.
 */
export async function createOfferAction(formData: FormData) {
  const { ids } = await ownedSupplierIds();
  const supplierId = String(formData.get("supplierId") ?? "");
  if (!owns(ids, supplierId)) {
    back("/vendeur/pieces", { ok: false, message: "Fournisseur non autorisé." });
  }

  const reference = String(formData.get("reference") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const sku = String(formData.get("sku") ?? "").trim() || reference;
  const costMinor = Number.parseInt(String(formData.get("costMinor") ?? ""), 10);
  const stock = Number.parseInt(String(formData.get("stock") ?? "0"), 10) || 0;
  const categoryId = String(formData.get("categoryId") ?? "") || null;

  if (!reference || !name || !Number.isFinite(costMinor) || costMinor <= 0) {
    back("/vendeur/pieces", {
      ok: false,
      message: "Référence, désignation et prix d'achat sont obligatoires.",
    });
  }

  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) back("/vendeur/pieces", { ok: false, message: "Fournisseur introuvable." });

  const existingOffer = await prisma.offer.findUnique({
    where: { supplierId_sku: { supplierId, sku } },
  });
  if (existingOffer) {
    back("/vendeur/pieces", {
      ok: false,
      message: `Vous avez déjà une pièce avec la référence interne ${sku}.`,
    });
  }

  // Rattachement à une pièce existante : référence principale ou équivalence.
  let product = await prisma.product.findFirst({
    where: {
      OR: [
        { reference: { equals: reference, mode: "insensitive" } },
        { references: { some: { reference: { equals: reference, mode: "insensitive" } } } },
      ],
    },
  });

  let attached = Boolean(product);
  if (!product) {
    const base = slugify(`${reference}-${name}`) || "piece";
    const taken = await prisma.product.findUnique({ where: { slug: base } });
    product = await prisma.product.create({
      data: {
        reference,
        slug: taken ? `${base.slice(0, 92)}-${Math.random().toString(36).slice(2, 8)}` : base,
        name,
        categoryId,
      },
    });
    attached = false;
  }

  await prisma.offer.create({
    data: {
      productId: product.id,
      supplierId,
      sku,
      costMinor,
      currency: supplier.currency,
      stock,
      stockSyncedAt: new Date(),
      priceSyncedAt: new Date(),
    },
  });

  back("/vendeur/pieces", {
    ok: true,
    message: attached
      ? `Pièce ajoutée et rattachée à la fiche existante « ${product.name} » : vos prix seront comparés aux autres fournisseurs.`
      : "Nouvelle pièce créée et mise en vente.",
  });
}
