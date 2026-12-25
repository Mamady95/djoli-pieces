import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { Flash, StatusPill } from "@/components/back-office";
import { ORDER_STATUS_LABELS, STATUS_LABELS } from "@/lib/fulfilment";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "Commandes" };

const FILTRES: Array<{ value: string; label: string }> = [
  { value: "", label: "Toutes" },
  { value: "PENDING", label: "À transmettre" },
  { value: "AWAITING_PAYMENT", label: "En attente de paiement" },
  { value: "PROCESSING", label: "En cours" },
  { value: "DELIVERED", label: "Livrées" },
  { value: "CANCELLED", label: "Annulées" },
];

export default async function AdminOrders({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string; msg?: string; err?: string }>;
}) {
  const { statut, msg, err } = await searchParams;

  const where =
    statut === "PENDING"
      ? { supplierOrders: { some: { status: "PENDING" as const } } }
      : statut
        ? { status: statut as OrderStatus }
        : {};

  const orders = await prisma.order.findMany({
    where,
    orderBy: { placedAt: "desc" },
    take: 100,
    include: {
      address: true,
      supplierOrders: { include: { supplier: true } },
    },
  });

  return (
    <>
      <Flash msg={msg} err={err} />

      <div className="flex flex-wrap gap-2">
        {FILTRES.map((filtre) => (
          <Link
            key={filtre.value}
            href={filtre.value ? `/admin/commandes?statut=${filtre.value}` : "/admin/commandes"}
            className={`rounded-lg px-3 py-1.5 text-sm ring-1 ${
              (statut ?? "") === filtre.value
                ? "bg-nuit-900 text-white ring-nuit-900"
                : "bg-white text-nuit-700 ring-nuit-200"
            }`}
          >
            {filtre.label}
          </Link>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {orders.map((order) => (
          <article key={order.id} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <Link
                href={`/admin/commandes/${order.number}`}
                className="reference text-lg font-semibold text-nuit-900 hover:text-ambre-600"
              >
                {order.number}
              </Link>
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
            </div>

            <p className="mt-1 text-sm text-nuit-600">
              {order.placedAt.toLocaleString("fr-FR")} · {order.address?.fullName} ·{" "}
              {order.address?.city}, {order.country} ·{" "}
              <span className="font-medium text-nuit-900">
                {formatMoney(order.totalMinor, order.currency)}
              </span>
            </p>

            <ul className="mt-2 flex flex-wrap gap-2 text-xs">
              {order.supplierOrders.map((sub) => (
                <li
                  key={sub.id}
                  className="rounded-full bg-nuit-50 px-2 py-1 text-nuit-700 ring-1 ring-nuit-100"
                >
                  {sub.supplier.name} — {STATUS_LABELS[sub.status]}
                </li>
              ))}
            </ul>
          </article>
        ))}

        {orders.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-nuit-400 shadow-sm ring-1 ring-nuit-100">
            Aucune commande dans ce filtre.
          </p>
        )}
      </div>
    </>
  );
}
