import { Card, Flash, StatusPill, buttonClass, buttonLightClass, inputClass } from "@/components/back-office";
import { requireRole, supplierIdsFor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NO_RESPONSE_HOURS, STATUS_LABELS } from "@/lib/fulfilment";
import { formatMoney } from "@/lib/money";
import { updateOrderStatusAction } from "./actions";

export const metadata = { title: "Commandes reçues" };

export default async function VendorOrders({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { msg, err } = await searchParams;
  const user = await requireRole("VENDOR");
  const ids = await supplierIdsFor(user);
  const where = ids === "ALL" ? {} : { supplierId: { in: ids } };

  const [aTraiter, enCours, livrees, commandes] = await Promise.all([
    prisma.supplierOrder.count({ where: { ...where, status: { in: ["PENDING", "SENT"] } } }),
    prisma.supplierOrder.count({ where: { ...where, status: { in: ["CONFIRMED", "SHIPPED"] } } }),
    prisma.supplierOrder.count({ where: { ...where, status: "DELIVERED" } }),
    prisma.supplierOrder.findMany({
      where,
      include: {
        supplier: true,
        items: true,
        order: { include: { address: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 50,
    }),
  ]);

  const urgent = (sentAt: Date | null) =>
    sentAt ? Date.now() - sentAt.getTime() > NO_RESPONSE_HOURS * 3_600_000 : false;

  return (
    <>
      <Flash msg={msg} err={err} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card
          title="À traiter"
          value={aTraiter}
          hint="à confirmer ou à refuser"
          tone={aTraiter > 0 ? "alerte" : "ok"}
        />
        <Card title="En cours" value={enCours} hint="confirmées ou expédiées" />
        <Card title="Livrées" value={livrees} tone="ok" />
      </div>

      <p className="mt-4 text-sm text-nuit-600">
        Le client a déjà commandé et attend votre réponse. Passé {NO_RESPONSE_HOURS} h sans
        confirmation, la commande est annulée et remboursée automatiquement.
      </p>

      <div className="mt-4 space-y-4">
        {commandes.map((sub) => (
          <article
            key={sub.id}
            className={`rounded-xl bg-white p-4 shadow-sm ring-1 ${
              urgent(sub.sentAt) && sub.status === "SENT"
                ? "ring-brique-600/30"
                : "ring-nuit-100"
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="reference font-semibold text-nuit-900">{sub.order.number}</p>
              <StatusPill
                label={STATUS_LABELS[sub.status]}
                tone={
                  sub.status === "PENDING" || sub.status === "SENT"
                    ? "attente"
                    : sub.status === "DELIVERED"
                      ? "ok"
                      : sub.status === "REJECTED" || sub.status === "NO_RESPONSE"
                        ? "alerte"
                        : "neutre"
                }
              />
            </div>

            <p className="mt-1 text-sm text-nuit-600">
              {sub.order.placedAt.toLocaleString("fr-FR")} ·{" "}
              {sub.order.address?.city}, {sub.order.country}
              {sub.sentAt && ` · transmise le ${sub.sentAt.toLocaleDateString("fr-FR")}`}
            </p>

            <ul className="mt-3 space-y-1 text-sm">
              {sub.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4">
                  <span className="text-nuit-700">
                    {item.quantity} × {item.productName}
                    <span className="reference block text-xs text-nuit-400">
                      Votre référence : {item.sku}
                    </span>
                  </span>
                  <span className="font-medium text-nuit-900">
                    {formatMoney(item.costMinor * item.quantity, item.costCurrency)}
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-2 text-sm text-nuit-600">
              Vous sera réglé :{" "}
              <span className="font-semibold text-nuit-900">
                {formatMoney(sub.costMinor, sub.costCurrency)}
              </span>
            </p>

            {sub.order.address && ["CONFIRMED", "SHIPPED"].includes(sub.status) && (
              <div className="mt-3 rounded-lg bg-nuit-50 p-3 text-sm text-nuit-700">
                <p className="font-medium text-nuit-900">Livrer à</p>
                <p>{sub.order.address.fullName} · {sub.order.address.phone}</p>
                <p>
                  {sub.order.address.line1} — {sub.order.address.city}
                </p>
                {sub.order.address.instructions && <p>Repère : {sub.order.address.instructions}</p>}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {(sub.status === "SENT" || sub.status === "PENDING") && (
                <>
                  <form action={updateOrderStatusAction}>
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="status" value="CONFIRMED" />
                    <button className={buttonClass}>J&apos;ai la pièce, je confirme</button>
                  </form>
                  <form action={updateOrderStatusAction} className="flex items-end gap-2">
                    <input type="hidden" name="supplierOrderId" value={sub.id} />
                    <input type="hidden" name="status" value="REJECTED" />
                    <input
                      name="reason"
                      placeholder="Motif (rupture, prix changé…)"
                      className={inputClass}
                    />
                    <button className={buttonLightClass}>Je ne peux pas servir</button>
                  </form>
                </>
              )}

              {sub.status === "CONFIRMED" && (
                <form action={updateOrderStatusAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="supplierOrderId" value={sub.id} />
                  <input type="hidden" name="status" value="SHIPPED" />
                  <div>
                    <label className="text-xs text-nuit-600">Transporteur</label>
                    <input name="carrier" className={inputClass} />
                  </div>
                  <div>
                    <label className="text-xs text-nuit-600">Numéro de suivi</label>
                    <input name="trackingNumber" className={inputClass} />
                  </div>
                  <button className={buttonClass}>J&apos;ai expédié</button>
                </form>
              )}

              {sub.status === "SHIPPED" && (
                <form action={updateOrderStatusAction}>
                  <input type="hidden" name="supplierOrderId" value={sub.id} />
                  <input type="hidden" name="status" value="DELIVERED" />
                  <button className={buttonClass}>Colis livré</button>
                </form>
              )}
            </div>

            {sub.failureReason && (
              <p className="mt-2 text-sm text-brique-600">{sub.failureReason}</p>
            )}
          </article>
        ))}

        {commandes.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-nuit-400 shadow-sm ring-1 ring-nuit-100">
            Aucune commande pour l&apos;instant.
          </p>
        )}
      </div>
    </>
  );
}
