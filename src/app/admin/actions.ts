"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupplierOrderStatus } from "@prisma/client";
import { audit, requireRole, signOut } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import {
  flagStaleSupplierOrders,
  markOrderPaid,
  refreshSupplierOrderStatus,
  setSupplierOrderStatus,
  transmitSupplierOrder,
} from "@/lib/fulfilment";
import { runSync } from "@/lib/sync";

function back(path: string, result: { ok: boolean; message: string }): never {
  const key = result.ok ? "msg" : "err";
  redirect(`${path}?${key}=${encodeURIComponent(result.message)}`);
}

export async function logoutAction() {
  await signOut();
  redirect("/connexion");
}

export async function transmitAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const id = String(formData.get("supplierOrderId") ?? "");
  const path = String(formData.get("retour") ?? "/admin/commandes");
  back(path, await transmitSupplierOrder(id, admin.id));
}

export async function refreshStatusAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const id = String(formData.get("supplierOrderId") ?? "");
  const path = String(formData.get("retour") ?? "/admin/commandes");
  back(path, await refreshSupplierOrderStatus(id, admin.id));
}

export async function setSupplierOrderStatusAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const id = String(formData.get("supplierOrderId") ?? "");
  const status = String(formData.get("status") ?? "") as SupplierOrderStatus;
  const path = String(formData.get("retour") ?? "/admin/commandes");
  back(
    path,
    await setSupplierOrderStatus(id, status, admin.id, {
      reason: String(formData.get("reason") ?? "") || undefined,
      carrier: String(formData.get("carrier") ?? "") || undefined,
      trackingNumber: String(formData.get("trackingNumber") ?? "") || undefined,
    }),
  );
}

export async function markPaidAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const path = String(formData.get("retour") ?? "/admin/commandes");
  back(path, await markOrderPaid(String(formData.get("orderId") ?? ""), admin.id));
}

export async function flagStaleAction() {
  const admin = await requireRole("ADMIN");
  const count = await flagStaleSupplierOrders(admin.id);
  back("/admin", {
    ok: true,
    message:
      count === 0
        ? "Aucune sous-commande en souffrance."
        : `${count} sous-commande(s) basculée(s) en « sans réponse » : elles doivent être annulées et remboursées.`,
  });
}

export async function runSyncAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const supplierId = String(formData.get("supplierId") ?? "");
  const type = String(formData.get("type") ?? "STOCK") as "CATALOG" | "STOCK";
  const path = `/admin/fournisseurs/${supplierId}`;
  back(path, await runSync(supplierId, type, admin.id, {
    force: formData.get("force") === "1",
  }));
}

export async function saveCredentialsAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const supplierId = String(formData.get("supplierId") ?? "");
  const entries: Array<[string, string]> = [];
  for (const key of ["email", "api_key", "client_id", "client_secret"]) {
    const value = String(formData.get(key) ?? "").trim();
    if (value) entries.push([key, value]);
  }

  if (entries.length === 0) {
    back(`/admin/fournisseurs/${supplierId}`, {
      ok: false,
      message: "Aucun identifiant saisi.",
    });
  }

  for (const [key, value] of entries) {
    await prisma.supplierCredential.upsert({
      where: { supplierId_key: { supplierId, key } },
      update: { valueEncrypted: encryptSecret(value) },
      create: { supplierId, key, valueEncrypted: encryptSecret(value) },
    });
  }
  // Le jeton en cache n'est plus valable si les identifiants changent.
  await prisma.supplierCredential.deleteMany({
    where: { supplierId, key: "access_token" },
  });
  // La valeur n'est jamais journalisée, seulement le fait qu'elle a changé.
  await audit(admin.id, "supplier.credentials", "Supplier", supplierId, undefined, {
    keys: entries.map(([key]) => key),
  });

  back(`/admin/fournisseurs/${supplierId}`, {
    ok: true,
    message: `${entries.length} identifiant(s) enregistré(s) et chiffré(s).`,
  });
}

export async function updateSupplierAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const supplierId = String(formData.get("supplierId") ?? "");
  const before = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!before) back("/admin/fournisseurs", { ok: false, message: "Fournisseur introuvable." });

  const number = (name: string, fallback: number) => {
    const raw = Number.parseInt(String(formData.get(name) ?? ""), 10);
    return Number.isFinite(raw) ? raw : fallback;
  };

  const after = await prisma.supplier.update({
    where: { id: supplierId },
    data: {
      status: String(formData.get("status") ?? before.status) as typeof before.status,
      originCountry: String(formData.get("originCountry") ?? before.originCountry)
        .toUpperCase()
        .slice(0, 2),
      defaultMarginBps: number("defaultMarginBps", before.defaultMarginBps),
      processingDays: number("processingDays", before.processingDays),
      catalogSyncMinHours: number("catalogSyncMinHours", before.catalogSyncMinHours),
      stockSyncMinMinutes: number("stockSyncMinMinutes", before.stockSyncMinMinutes),
      stockDisplayCap: formData.get("stockDisplayCap")
        ? number("stockDisplayCap", 0) || null
        : null,
      simulationMode: formData.get("simulationMode") === "on",
      contactPhone: String(formData.get("contactPhone") ?? "") || null,
      contactWhatsapp: String(formData.get("contactWhatsapp") ?? "") || null,
    },
  });

  await audit(admin.id, "supplier.update", "Supplier", supplierId, before, after);
  revalidatePath("/admin/fournisseurs");
  back(`/admin/fournisseurs/${supplierId}`, { ok: true, message: "Fournisseur mis à jour." });
}

export async function saveZoneAction(formData: FormData) {
  await requireRole("ADMIN");
  const supplierId = String(formData.get("supplierId") ?? "");
  const country = String(formData.get("country") ?? "").toUpperCase().slice(0, 2);
  if (!country) {
    back(`/admin/fournisseurs/${supplierId}`, { ok: false, message: "Pays manquant." });
  }

  const int = (name: string) => Number.parseInt(String(formData.get(name) ?? "0"), 10) || 0;
  if (formData.get("supprimer") === "1") {
    await prisma.supplierZone.deleteMany({ where: { supplierId, country } });
    back(`/admin/fournisseurs/${supplierId}`, {
      ok: true,
      message: `${country} retiré des destinations desservies.`,
    });
  }

  await prisma.supplierZone.upsert({
    where: { supplierId_country: { supplierId, country } },
    update: {
      shippingMinor: int("shippingMinor"),
      leadTimeMinDays: int("leadTimeMinDays"),
      leadTimeMaxDays: int("leadTimeMaxDays"),
      active: formData.get("active") === "on",
    },
    create: {
      supplierId,
      country,
      shippingMinor: int("shippingMinor"),
      leadTimeMinDays: int("leadTimeMinDays"),
      leadTimeMaxDays: int("leadTimeMaxDays"),
      active: true,
    },
  });
  back(`/admin/fournisseurs/${supplierId}`, { ok: true, message: `Zone ${country} enregistrée.` });
}

export async function saveFxAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const base = String(formData.get("base") ?? "").toUpperCase();
  const quote = String(formData.get("quote") ?? "").toUpperCase();
  const rate = Number.parseFloat(String(formData.get("rate") ?? ""));
  const bufferBps = Number.parseInt(String(formData.get("bufferBps") ?? "300"), 10) || 0;

  if (!base || !quote || !(rate > 0)) {
    back("/admin/reglages", { ok: false, message: "Taux de change invalide." });
  }

  await prisma.fxRate.upsert({
    where: { base_quote: { base, quote } },
    update: { rate: String(rate), bufferBps, fetchedAt: new Date(), source: "back-office" },
    create: { base, quote, rate: String(rate), bufferBps, source: "back-office" },
  });
  await audit(admin.id, "fx.update", "FxRate", `${base}->${quote}`, undefined, { rate, bufferBps });
  back("/admin/reglages", { ok: true, message: `Taux ${base} → ${quote} enregistré.` });
}

export async function saveDutyAction(formData: FormData) {
  await requireRole("ADMIN");
  const country = String(formData.get("country") ?? "").toUpperCase().slice(0, 2);
  const categoryId = String(formData.get("categoryId") ?? "") || null;
  const rateBps = Number.parseInt(String(formData.get("rateBps") ?? "0"), 10) || 0;

  // Pas d'upsert : en SQL deux NULL ne sont pas égaux, donc la règle
  // générale (toutes catégories, categoryId nul) ne serait jamais retrouvée
  // et se dupliquerait à chaque enregistrement.
  const existing = await prisma.dutyRule.findFirst({ where: { country, categoryId } });
  if (existing) {
    await prisma.dutyRule.update({ where: { id: existing.id }, data: { rateBps } });
  } else {
    await prisma.dutyRule.create({ data: { country, categoryId, rateBps } });
  }
  back("/admin/reglages", {
    ok: true,
    message: `Douane ${country} mise à jour (${(rateBps / 100).toFixed(2)} %).`,
  });
}

export async function saveMarginAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("marginRuleId") ?? "");
  const marginBps = Number.parseInt(String(formData.get("marginBps") ?? "0"), 10) || 0;
  await prisma.marginRule.update({ where: { id }, data: { marginBps } });
  back("/admin/reglages", {
    ok: true,
    message: `Marge mise à jour (${(marginBps / 100).toFixed(2)} %).`,
  });
}
