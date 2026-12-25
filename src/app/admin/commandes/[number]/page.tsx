import { notFound } from "next/navigation";
import { Flash, StatusPill, buttonClass, buttonLightClass, inputClass } from "@/components/back-office";
import { ORDER_STATUS_LABELS, STATUS_LABELS } from "@/lib/fulfilment";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import {
  markPaidAction,
  refreshStatusAction,
  setSupplierOrderStatusAction,
  transmitAction,
} from "../../actions";

export const metadata = { title: "Commande" };

export default async function AdminOrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { number } = await params;
  const { msg, err } = await searchParams;

  const order = await prisma.order.findUnique({
    where: { number },
    include: {
      address: true,
      payments: true,
      supplierOrders: {
        include: { supplier: true, items: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!order) notFound();

  const retour = `/admin/commandes/${order.number}`;
  const marge = order.supplierOrders.reduce((sum, sub) => {
    const vente = sub.items.reduce((total, item) => total + item.unitMinor * item.quantity, 0);
    return sum + vente;
  }, 0);

  return (
    <>
      <Flash msg={msg} err={err} />

      <header className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="reference text-xl font-bold text-nuit-900">{order.number}</h1>
          <StatusPill
            label={ORDER_STATUS_LABELS[order.status]}
            tone={order.status === "AWAITING_PAYMENT" ? "attente" : "neutre"}
          />
        </div>
        <p className="mt-2 text-sm text-nuit-600">
          {order.placedAt.toLocaleString("fr-FR")} · Total{" "}
          <span className="font-semibold text-nuit-900">
            {formatMoney(order.totalMinor, order.currency)}
          </span>{" "}
          · {order.supplierOrders.length} fournisseur(s)
        </p>

        {order.address && (
          <div className="mt-3 rounded-lg bg-nuit-50 p-3 text-sm text-nuit-700">
            <p className="font-medium text-nuit-900">{order.address.fullName}</p>
            <p>{order.address.phone}</p>
            <p>
              {order.address.line1}
              {order.address.line2 ? `, ${order.address.line2}` : ""} — {order.address.city},{" "}
              {order.address.country}
            </p>
            {order.address.instructions && (
              <p className="mt-1 text-nuit-600">Repère : {order.address.instructions}</p>
            )}
          </div>
        )}

        {order.status === "AWAITING_PAYMENT" && (
          <form action={markPaidAction} className="mt-3">
            <input type="hidden" name="orderId" value={order.id} />
            <input type="hidden" name="retour" value={retour} />
            <button className={buttonClass}>Marquer comme payée (règlement hors ligne)</button>
          </form>
        )}
      </header>

      <section className="mt-4 space-y-4">
        {order.supplierOrders.map((sub) => {
          const vente = sub.items.reduce(
            (total, item) => total + item.unitMinor * item.quantity,
            0,
          );
          return (
            <article key={sub.id} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-nuit-900">{sub.supplier.name}</p>
                <StatusPill
                  label={STATUS_LABELS[sub.status]}
                  tone={
                    sub.status === "PENDING"
                      ? "attente"
                      : sub.status === "REJECTED" || sub.status === "NO_RESPONSE"
                        ? "alerte"
                        : sub.status === "DELIVERED"
                          ? "ok"
                          : "neutre"
                  }
                />
              </div>

              <ul className="mt-3 space-y-1 text-sm">
                {sub.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4">
                    <span className="text-nuit-700">
                      {item.quantity} × {item.productName}
                      <span className="reference block text-xs text-nuit-400">
                        {item.reference} · SKU {item.sku}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium text-nuit-900">
                        {formatMoney(item.unitMinor * item.quantity, item.currency)}
                      </span>
                      <span className="block text-xs text-nuit-400">
                        achat {formatMoney(item.costMinor * item.quantity, item.costCurrency)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>

              <p className="mt-2 text-xs text-nuit-400">
                Vente {formatMoney(vente, order.currency)} · dû au fournisseur{" "}
                {formatMoney(sub.costMinor, sub.costCurrency)}
                {sub.externalRef ? ` · référence fournisseur ${sub.externalRef}` : ""}
              </p>

              {sub.awaitingSupplierPayment && (
                <p className="mt-2 rounded-lg bg-ambre-50 px-3 py-2 text-sm text-ambre-600">
                  <strong>À régler chez {sub.supplier.name}.</strong> La commande y est
                  créée mais impayée : tant qu&apos;elle n&apos;est pas réglée depuis le
                  solde du compte, elle ne part pas en préparation — et le client, lui, a
                  déjà payé.
                </p>
              )}

              {sub.failureReason && (
                <p className="mt-2 rounded-lg bg-brique-50 px-3 py-2 text-sm text-brique-600">
                  {sub.failureReason}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {sub.status === "PENDING" && (
                  <form action={transmitAction}>
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="retour" value={retour} />
                    <button className={buttonClass}>Transmettre au fournisseur</button>
                  </form>
                )}

                {(sub.status === "SENT" || sub.status === "CONFIRMED") && (
                  <form action={setSupplierOrderStatusAction} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="retour" value={retour} />
                    <input type="hidden" name="status" value="SHIPPED" />
                    <div>
                      <label className="text-xs text-nuit-600">Transporteur</label>
                      <input name="carrier" className={inputClass} placeholder="DHL, CJPacket…" />
                    </div>
                    <div>
                      <label className="text-xs text-nuit-600">Numéro de suivi</label>
                      <input name="trackingNumber" className={inputClass} />
                    </div>
                    <button className={buttonClass}>Marquer expédiée</button>
                  </form>
                )}

                {sub.externalRef && (
                  <form action={refreshStatusAction}>
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="retour" value={retour} />
                    <button className={buttonLightClass}>Relever le statut chez le fournisseur</button>
                  </form>
                )}

                {sub.status === "SENT" && (
                  <form action={setSupplierOrderStatusAction}>
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="retour" value={retour} />
                    <input type="hidden" name="status" value="CONFIRMED" />
                    <button className={buttonLightClass}>Confirmée par le fournisseur</button>
                  </form>
                )}

                {sub.status === "SHIPPED" && (
                  <form action={setSupplierOrderStatusAction}>
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="retour" value={retour} />
                    <input type="hidden" name="status" value="DELIVERED" />
                    <button className={buttonClass}>Marquer livrée</button>
                  </form>
                )}

                {["PENDING", "SENT", "CONFIRMED", "NO_RESPONSE"].includes(sub.status) && (
                  <form action={setSupplierOrderStatusAction} className="flex items-end gap-2">
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="retour" value={retour} />
                    <input type="hidden" name="status" value="CANCELLED" />
                    <input
                      name="reason"
                      placeholder="Motif de l'annulation"
                      className={inputClass}
                    />
                    <button className={buttonLightClass}>Annuler</button>
                  </form>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <p className="mt-4 text-xs text-nuit-400">
        Total des lignes : {formatMoney(marge, order.currency)}. Les prix d&apos;achat
        historisés permettent de recalculer la marge réellement réalisée, même des mois
        plus tard.
      </p>
    </>
  );
}
