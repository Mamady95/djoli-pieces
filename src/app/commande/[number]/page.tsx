import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { formatMoney } from "@/lib/money";
import { getOrderByNumber } from "@/lib/orders";
import { currentDestination } from "@/lib/session";

export const metadata = { title: "Commande enregistrée" };

const STATUS_LABELS: Record<string, string> = {
  PENDING: "En attente de transmission",
  SENT: "Transmise au fournisseur",
  CONFIRMED: "Confirmée par le fournisseur",
  REJECTED: "Refusée — remboursement en cours",
  NO_RESPONSE: "Sans réponse du fournisseur",
  SHIPPED: "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
  REFUNDED: "Remboursée",
};

export default async function OrderPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const { number } = await params;
  const destination = await currentDestination();
  const order = await getOrderByNumber(number);
  if (!order) notFound();

  return (
    <>
      <SiteHeader destination={destination} />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <div className="rounded-xl bg-vert-50 p-5 ring-1 ring-vert-600/20">
          <h1 className="text-xl font-bold text-vert-700">Commande enregistrée</h1>
          <p className="reference mt-1 text-2xl font-bold text-nuit-900">{order.number}</p>
          <p className="mt-2 text-sm text-nuit-700">
            Notez ce numéro. Nous vous contactons au {order.address?.phone} pour le
            règlement, puis la commande part chez le fournisseur.
          </p>
        </div>

        <section className="mt-6 space-y-4">
          {order.supplierOrders.map((supplierOrder) => (
            <article
              key={supplierOrder.id}
              className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100"
            >
              <header className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-nuit-900">
                  {supplierOrder.supplier.name}
                </p>
                <span className="rounded-full bg-nuit-100 px-2 py-0.5 text-xs font-medium text-nuit-700">
                  {STATUS_LABELS[supplierOrder.status] ?? supplierOrder.status}
                </span>
              </header>

              <ul className="mt-3 space-y-2 text-sm">
                {supplierOrder.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4">
                    <span className="text-nuit-700">
                      {item.quantity} × {item.productName}
                      <span className="reference block text-xs text-nuit-400">
                        Réf. {item.reference}
                      </span>
                    </span>
                    <span className="font-medium text-nuit-900">
                      {formatMoney(item.unitMinor * item.quantity, item.currency)}
                    </span>
                  </li>
                ))}
              </ul>

              {supplierOrder.trackingNumber && (
                <p className="reference mt-3 text-sm text-nuit-600">
                  Suivi {supplierOrder.carrier} : {supplierOrder.trackingNumber}
                </p>
              )}
            </article>
          ))}
        </section>

        <div className="mt-6 flex items-baseline justify-between rounded-xl bg-nuit-900 px-5 py-4 text-white">
          <span className="text-nuit-200">Total</span>
          <span className="text-xl font-bold">
            {formatMoney(order.totalMinor, order.currency)}
          </span>
        </div>

        <p className="mt-6 text-sm text-nuit-600">
          Chaque fournisseur suit sa propre partie de la commande : les colis peuvent
          arriver séparément.
        </p>

        <Link
          href="/recherche"
          className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-nuit-900 ring-1 ring-nuit-200"
        >
          Continuer mes achats
        </Link>
      </main>

      <SiteFooter />
    </>
  );
}
