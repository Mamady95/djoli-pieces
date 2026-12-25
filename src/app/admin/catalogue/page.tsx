import Link from "next/link";
import { Flash, StatusPill } from "@/components/back-office";
import { STOCK_STALE_HOURS } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "Catalogue" };

export default async function AdminCatalogue({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string; q?: string; perimes?: string }>;
}) {
  const { msg, err, q, perimes } = await searchParams;
  const staleLimit = new Date(Date.now() - STOCK_STALE_HOURS * 3_600_000);

  const offers = await prisma.offer.findMany({
    where: {
      ...(perimes === "1"
        ? { OR: [{ stockSyncedAt: null }, { stockSyncedAt: { lt: staleLimit } }] }
        : {}),
      ...(q
        ? {
            OR: [
              { sku: { contains: q, mode: "insensitive" } },
              { product: { name: { contains: q, mode: "insensitive" } } },
              { product: { reference: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: { product: true, supplier: true },
    orderBy: [{ supplier: { name: "asc" } }, { product: { name: "asc" } }],
    take: 200,
  });

  return (
    <>
      <Flash msg={msg} err={err} />

      <form className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Référence, SKU ou désignation"
          className="w-full max-w-sm rounded-lg bg-white px-3 py-2 text-sm text-nuit-900 ring-1 ring-nuit-200"
        />
        <button className="rounded-lg bg-nuit-900 px-3 py-2 text-sm font-semibold text-white">
          Filtrer
        </button>
        <Link
          href={perimes === "1" ? "/admin/catalogue" : "/admin/catalogue?perimes=1"}
          className={`rounded-lg px-3 py-2 text-sm ring-1 ${
            perimes === "1"
              ? "bg-brique-50 text-brique-600 ring-brique-600/20"
              : "bg-white text-nuit-700 ring-nuit-200"
          }`}
        >
          Stocks périmés seulement
        </Link>
      </form>

      <div className="mt-4 overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-nuit-100">
        <table className="w-full text-sm">
          <thead className="bg-nuit-50 text-left text-nuit-600">
            <tr>
              <th className="px-3 py-2">Pièce</th>
              <th className="px-3 py-2">Fournisseur</th>
              <th className="px-3 py-2">SKU</th>
              <th className="px-3 py-2">Prix d&apos;achat</th>
              <th className="px-3 py-2">Stock</th>
              <th className="px-3 py-2">Rafraîchi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-nuit-100">
            {offers.map((offer) => {
              const perime =
                !offer.stockSyncedAt || offer.stockSyncedAt < staleLimit;
              return (
                <tr key={offer.id} className={offer.active ? "" : "opacity-50"}>
                  <td className="px-3 py-2">
                    <Link
                      href={`/piece/${offer.product.slug}`}
                      className="font-medium text-nuit-900 hover:text-ambre-600"
                    >
                      {offer.product.name}
                    </Link>
                    <span className="reference block text-xs text-nuit-400">
                      {offer.product.reference}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-nuit-600">{offer.supplier.name}</td>
                  <td className="reference px-3 py-2 text-xs text-nuit-600">{offer.sku}</td>
                  <td className="px-3 py-2 text-nuit-900">
                    {formatMoney(offer.costMinor, offer.currency)}
                  </td>
                  <td className="px-3 py-2">
                    {offer.stock}
                    {offer.stockCapped && "+"}
                  </td>
                  <td className="px-3 py-2">
                    {offer.stockSyncedAt ? (
                      <StatusPill
                        label={offer.stockSyncedAt.toLocaleString("fr-FR")}
                        tone={perime ? "alerte" : "ok"}
                      />
                    ) : (
                      <StatusPill label="jamais" tone="alerte" />
                    )}
                  </td>
                </tr>
              );
            })}
            {offers.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-nuit-400">
                  Aucune offre dans ce filtre.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-nuit-400">
        Une quantité non rafraîchie depuis plus de {STOCK_STALE_HOURS} h est affichée au
        client comme « disponibilité à confirmer », jamais comme « en stock ».
      </p>
    </>
  );
}
