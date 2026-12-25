/**
 * Synchronisations fournisseurs.
 *
 * Chaque lancement est journalisé (SyncJob) : c'est ce qui permet de respecter
 * les quotas d'API — dépasser une limite peut faire suspendre un compte
 * revendeur — et de savoir depuis quand une quantité affichée n'a pas été
 * rafraîchie.
 */

import type { SyncJobType } from "@prisma/client";
import { audit } from "./auth";
import { prisma } from "./db";
import { connectorFor } from "./suppliers/registry";

type SyncResult = { ok: true; message: string } | { ok: false; message: string };

function minutesSince(date: Date): number {
  return (Date.now() - date.getTime()) / 60_000;
}

/** Dernier lancement réussi de chaque type, pour l'affichage et les quotas. */
export async function lastSyncs(supplierId: string) {
  const jobs = await prisma.syncJob.findMany({
    where: { supplierId },
    orderBy: { startedAt: "desc" },
    take: 20,
  });
  return {
    recent: jobs,
    lastCatalog: jobs.find((job) => job.type === "CATALOG" && job.status !== "FAILED"),
    lastStock: jobs.find((job) => job.type === "STOCK" && job.status !== "FAILED"),
  };
}

async function guardQuota(
  supplierId: string,
  type: SyncJobType,
  minMinutes: number,
): Promise<string | null> {
  const last = await prisma.syncJob.findFirst({
    where: { supplierId, type, status: { not: "FAILED" } },
    orderBy: { startedAt: "desc" },
  });
  if (!last) return null;
  const elapsed = minutesSince(last.startedAt);
  if (elapsed >= minMinutes) return null;

  const remaining = Math.ceil(minMinutes - elapsed);
  return remaining >= 60
    ? `Quota du fournisseur : prochaine synchronisation possible dans ${Math.ceil(remaining / 60)} h.`
    : `Quota du fournisseur : prochaine synchronisation possible dans ${remaining} min.`;
}

export async function runSync(
  supplierId: string,
  type: "CATALOG" | "STOCK",
  actorId: string | null,
  options: { force?: boolean } = {},
): Promise<SyncResult> {
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return { ok: false, message: "Fournisseur introuvable." };

  const minMinutes =
    type === "CATALOG" ? supplier.catalogSyncMinHours * 60 : supplier.stockSyncMinMinutes;
  if (!options.force) {
    const blocked = await guardQuota(supplierId, type, minMinutes);
    if (blocked) return { ok: false, message: blocked };
  }

  const job = await prisma.syncJob.create({
    data: { supplierId, type, status: "RUNNING" },
  });

  try {
    const connector = await connectorFor(supplierId);
    if (type === "CATALOG" && !connector.capabilities.catalog) {
      await prisma.syncJob.update({
        where: { id: job.id },
        data: { status: "SUCCESS", finishedAt: new Date(), report: { skipped: true } },
      });
      return {
        ok: false,
        message: `${supplier.name} n'a pas de catalogue à importer : ses pièces sont saisies dans le back-office vendeur.`,
      };
    }

    const report =
      type === "CATALOG"
        ? await connector.syncCatalog()
        : await connector.syncStock(
            (
              await prisma.offer.findMany({
                where: { supplierId, active: true },
                select: { sku: true },
              })
            ).map((offer) => offer.sku),
          );

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: report.partial ? "PARTIAL" : "SUCCESS",
        finishedAt: new Date(),
        itemsSeen: report.itemsSeen,
        itemsChanged: report.itemsChanged,
        requestsUsed: report.requestsUsed,
        error: report.errors[0] ?? null,
        report: { errors: report.errors.slice(0, 20) },
      },
    });
    await audit(actorId, `sync.${type.toLowerCase()}`, "Supplier", supplierId);

    const label = type === "CATALOG" ? "Catalogue" : "Stocks";
    // Une donnée simulée doit se signaler partout où elle apparaît, sans quoi
    // elle finit par être prise pour un vrai stock.
    const origine = supplier.simulationMode ? " Données simulées, pas l'API réelle." : "";
    return {
      ok: !report.partial,
      message: report.partial
        ? `${label} : synchronisation partielle, ${report.itemsChanged} ligne(s) mise(s) à jour. ${report.errors[0] ?? ""}${origine}`
        : `${label} : ${report.itemsChanged} ligne(s) mise(s) à jour sur ${report.itemsSeen} vue(s).${origine}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.syncJob.update({
      where: { id: job.id },
      data: { status: "FAILED", finishedAt: new Date(), error: message },
    });
    return { ok: false, message: `Synchronisation impossible : ${message}` };
  }
}
