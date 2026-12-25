import Link from "next/link";
import { Card, Flash, StatusPill, buttonClass } from "@/components/back-office";
import {
  NO_RESPONSE_HOURS,
  ORDER_STATUS_LABELS,
  STATUS_LABELS,
  staleSupplierOrders,
} from "@/lib/fulfilment";
import { STOCK_STALE_HOURS } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { flagStaleAction } from "./actions";

export const metadata = { title: "Tableau de bord" };

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { msg, err } = await searchParams;
  const staleLimit = new Date(Date.now() - STOCK_STALE_HOURS * 3_600_000);

  const [
    aTransmettre,
    enAttentePaiement,
    stale,
    stockPerime,
    sansIdentifiants,
    aReglerChezFournisseur,
    enSimulation,
    dernieres,
  ] = await Promise.all([
      prisma.supplierOrder.count({ where: { status: "PENDING" } }),
      prisma.order.count({ where: { status: "AWAITING_PAYMENT" } }),
      staleSupplierOrders(),
      prisma.offer.count({
        where: {
          active: true,
          OR: [{ stockSyncedAt: null }, { stockSyncedAt: { lt: staleLimit } }],
        },
      }),
      prisma.supplier.findMany({
        where: {
          status: "ACTIVE",
          type: { not: "MANUAL" },
          simulationMode: false,
          credentials: { none: { key: "api_key" } },
        },
        select: { id: true, name: true },
      }),
      prisma.supplierOrder.count({ where: { awaitingSupplierPayment: true } }),
      prisma.supplier.findMany({
        where: { simulationMode: true },
        select: { id: true, name: true },
      }),
      prisma.order.findMany({
        orderBy: { placedAt: "desc" },
        take: 8,
        include: { supplierOrders: { include: { supplier: true } } },
      }),
    ]);

  return (
    <>
      <Flash msg={msg} err={err} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card
          title="À transmettre"
          value={aTransmettre}
          hint="sous-commandes en attente d'envoi au fournisseur"
          tone={aTransmettre > 0 ? "alerte" : "ok"}
          href="/admin/commandes?statut=PENDING"
        />
        <Card
          title="En attente de paiement"
          value={enAttentePaiement}
          hint="règlement hors ligne à encaisser"
          href="/admin/commandes?statut=AWAITING_PAYMENT"
        />
        <Card
          title={`Sans réponse (+${NO_RESPONSE_HOURS} h)`}
          value={stale.length}
          hint="argent encaissé, fournisseur silencieux"
          tone={stale.length > 0 ? "alerte" : "ok"}
        />
        <Card
          title="À régler chez le fournisseur"
          value={aReglerChezFournisseur}
          hint="commande créée mais impayée : le colis ne part pas"
          tone={aReglerChezFournisseur > 0 ? "alerte" : "ok"}
          href="/admin/commandes"
        />
        <Card
          title="Stocks périmés"
          value={stockPerime}
          hint={`non rafraîchis depuis plus de ${STOCK_STALE_HOURS} h`}
          tone={stockPerime > 0 ? "alerte" : "ok"}
          href="/admin/catalogue"
        />
      </div>

      {enSimulation.length > 0 && (
        <p className="mt-6 rounded-xl bg-ambre-50 px-4 py-3 text-sm text-ambre-600 ring-1 ring-ambre-500/30">
          <strong>Mode simulation</strong> actif pour{" "}
          {enSimulation.map((supplier) => supplier.name).join(", ")} : leur catalogue,
          leurs stocks et les commandes qui leur sont transmises sont inventés par un
          faux serveur. À couper avant toute vente réelle.
        </p>
      )}

      {sansIdentifiants.length > 0 && (
        <section className="mt-6 rounded-xl bg-ambre-50 p-4 ring-1 ring-ambre-500/30">
          <p className="font-semibold text-ambre-600">
            Fournisseurs sans identifiants d&apos;API
          </p>
          <p className="mt-1 text-sm text-nuit-700">
            Leurs offres sont visibles au catalogue, mais la synchronisation et la
            transmission automatique des commandes resteront bloquées tant que la clé
            n&apos;est pas saisie.
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {sansIdentifiants.map((supplier) => (
              <li key={supplier.id}>
                <Link
                  href={`/admin/fournisseurs/${supplier.id}`}
                  className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-nuit-900 ring-1 ring-nuit-200"
                >
                  {supplier.name} →
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stale.length > 0 && (
        <section className="mt-6 rounded-xl bg-white p-4 shadow-sm ring-1 ring-brique-600/20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-nuit-900">
                Sous-commandes sans réponse depuis plus de {NO_RESPONSE_HOURS} h
              </p>
              <p className="mt-1 text-sm text-nuit-600">
                Le client a payé et attend. Règle du cahier des charges : basculer en
                « sans réponse », annuler et rembourser.
              </p>
            </div>
            <form action={flagStaleAction}>
              <button className={buttonClass}>Basculer en « sans réponse »</button>
            </form>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {stale.slice(0, 10).map((supplierOrder) => (
              <li key={supplierOrder.id} className="flex justify-between gap-4">
                <Link
                  href={`/admin/commandes/${supplierOrder.order.number}`}
                  className="reference text-nuit-900 hover:text-ambre-600"
                >
                  {supplierOrder.order.number}
                </Link>
                <span className="text-nuit-600">{supplierOrder.supplier.name}</span>
                <span className="text-nuit-400">
                  transmise le {supplierOrder.sentAt?.toLocaleDateString("fr-FR")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold text-nuit-900">Dernières commandes</h2>
          <Link href="/admin/commandes" className="text-sm text-nuit-600 hover:text-ambre-600">
            Toutes les commandes
          </Link>
        </div>

        <div className="mt-3 overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-nuit-100">
          <table className="w-full text-sm">
            <thead className="bg-nuit-50 text-left text-nuit-600">
              <tr>
                <th className="px-4 py-2">Numéro</th>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Fournisseurs</th>
                <th className="px-4 py-2">Total</th>
                <th className="px-4 py-2">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-nuit-100">
              {dernieres.map((order) => (
                <tr key={order.id}>
                  <td className="px-4 py-2">
                    <Link
                      href={`/admin/commandes/${order.number}`}
                      className="reference font-medium text-nuit-900 hover:text-ambre-600"
                    >
                      {order.number}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-nuit-600">
                    {order.placedAt.toLocaleDateString("fr-FR")}
                  </td>
                  <td className="px-4 py-2 text-nuit-600">
                    {order.supplierOrders
                      .map((sub) => `${sub.supplier.name} (${STATUS_LABELS[sub.status]})`)
                      .join(" · ")}
                  </td>
                  <td className="px-4 py-2 font-medium text-nuit-900">
                    {formatMoney(order.totalMinor, order.currency)}
                  </td>
                  <td className="px-4 py-2">
                    <StatusPill
                      label={ORDER_STATUS_LABELS[order.status]}
                      tone={
                        order.status === "AWAITING_PAYMENT"
                          ? "attente"
                          : order.status === "DELIVERED"
                            ? "ok"
                            : order.status === "CANCELLED"
                              ? "alerte"
                              : "neutre"
                      }
                    />
                  </td>
                </tr>
              ))}
              {dernieres.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-nuit-400">
                    Aucune commande pour l&apos;instant.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
