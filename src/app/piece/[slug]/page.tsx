import Link from "next/link";
import { notFound } from "next/navigation";
import { addToCartAction } from "@/app/actions";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StockBadge } from "@/components/stock-badge";
import { getPart } from "@/lib/catalog";
import { formatMoney } from "@/lib/money";
import { currentDestination } from "@/lib/session";

type PartPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ erreur?: string }>;
};

export async function generateMetadata({ params }: PartPageProps) {
  const { slug } = await params;
  const destination = await currentDestination();
  const part = await getPart(slug, destination.country, destination.currency);
  return { title: part ? `${part.name} — ${part.reference}` : "Pièce introuvable" };
}

export default async function PartPage({ params, searchParams }: PartPageProps) {
  const { slug } = await params;
  const { erreur } = await searchParams;
  const destination = await currentDestination();
  const part = await getPart(slug, destination.country, destination.currency);
  if (!part) notFound();

  return (
    <>
      <SiteHeader destination={destination} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <nav className="text-sm text-nuit-400">
          <Link href="/recherche" className="hover:text-nuit-900">
            Catalogue
          </Link>
          {part.categoryName && <span> · {part.categoryName}</span>}
        </nav>

        {erreur && (
          <p className="mt-4 rounded-xl bg-brique-50 px-4 py-3 text-sm text-brique-600 ring-1 ring-brique-600/20">
            {erreur}
          </p>
        )}

        <header className="mt-4">
          <p className="text-sm uppercase tracking-wide text-nuit-400">
            {part.brand ?? "Équipementier non précisé"}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-nuit-900 sm:text-3xl">
            {part.name}
          </h1>
          <p className="reference mt-2 text-nuit-600">Référence {part.reference}</p>
          {part.equivalentReferences.length > 0 && (
            <p className="reference mt-1 text-sm text-nuit-400">
              Équivalences : {part.equivalentReferences.join(" · ")}
            </p>
          )}
        </header>

        {part.description && (
          <p className="mt-4 max-w-2xl text-nuit-700">{part.description}</p>
        )}

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-nuit-900">
            {part.offers.length > 1
              ? `${part.offers.length} fournisseurs pour cette pièce`
              : "Disponibilité"}
          </h2>
          <p className="mt-1 text-sm text-nuit-600">
            Prix pour une livraison en {destination.name}, transport et douane compris.
          </p>

          {part.offers.length === 0 ? (
            <p className="mt-4 rounded-xl bg-white p-6 text-sm text-nuit-600 shadow-sm ring-1 ring-nuit-100">
              Aucun fournisseur ne livre cette pièce en {destination.name} pour le
              moment. Changez de destination, ou demandez-la : elle peut être
              commandée à la pièce.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {part.offers.map((offer, index) => (
                <li
                  key={offer.offerId}
                  className={`rounded-xl bg-white p-4 shadow-sm ring-1 ${
                    index === 0 && offer.stock > 0
                      ? "ring-ambre-400"
                      : "ring-nuit-100"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-nuit-900">
                        {offer.supplierName}
                        {index === 0 && offer.stock > 0 && (
                          <span className="ml-2 rounded-full bg-ambre-50 px-2 py-0.5 text-xs font-medium text-ambre-600">
                            Meilleur prix
                          </span>
                        )}
                      </p>
                      <p className="reference mt-1 text-xs text-nuit-400">
                        {offer.sku}
                        {offer.variantLabel ? ` · ${offer.variantLabel}` : ""}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StockBadge offer={offer} />
                        <span className="text-xs text-nuit-600">
                          Livraison estimée {offer.leadTimeMinDays}–
                          {offer.leadTimeMaxDays} jours
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-2xl font-bold text-nuit-900">
                        {formatMoney(offer.price.saleMinor, offer.price.currency)}
                      </p>
                      <details className="mt-1 text-xs text-nuit-400">
                        <summary className="cursor-pointer">Détail du prix</summary>
                        <dl className="mt-2 space-y-0.5 text-left">
                          <div className="flex justify-between gap-6">
                            <dt>Pièce</dt>
                            <dd>{formatMoney(offer.price.costMinor, offer.price.currency)}</dd>
                          </div>
                          <div className="flex justify-between gap-6">
                            <dt>Transport</dt>
                            <dd>
                              {formatMoney(offer.price.shippingMinor, offer.price.currency)}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-6">
                            <dt>Douane estimée</dt>
                            <dd>{formatMoney(offer.price.dutyMinor, offer.price.currency)}</dd>
                          </div>
                          <div className="flex justify-between gap-6">
                            <dt>Service Djoli</dt>
                            <dd>
                              {formatMoney(
                                offer.price.marginMinor + offer.price.roundingMinor,
                                offer.price.currency,
                              )}
                            </dd>
                          </div>
                        </dl>
                      </details>

                      {offer.stock > 0 && (
                        <form action={addToCartAction} className="mt-3 flex items-center gap-2">
                          <input type="hidden" name="offerId" value={offer.offerId} />
                          <input type="hidden" name="slug" value={part.slug} />
                          <label className="sr-only" htmlFor={`qty-${offer.offerId}`}>
                            Quantité
                          </label>
                          <input
                            id={`qty-${offer.offerId}`}
                            type="number"
                            name="quantity"
                            min={1}
                            max={Math.max(1, offer.stock)}
                            defaultValue={1}
                            className="w-16 rounded-lg px-2 py-2 text-sm ring-1 ring-nuit-200"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-nuit-900 px-4 py-2 text-sm font-semibold text-white hover:bg-nuit-800"
                          >
                            Commander
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {part.fitments.length > 0 && (
          <section className="mt-8">
            <h2 className="text-lg font-semibold text-nuit-900">Véhicules compatibles</h2>
            <ul className="mt-3 grid gap-2 text-sm text-nuit-700 sm:grid-cols-2">
              {part.fitments.map((fitment) => (
                <li key={fitment} className="rounded-lg bg-white px-3 py-2 ring-1 ring-nuit-100">
                  {fitment}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-nuit-400">
              Vérifiez la référence inscrite sur la pièce que vous remplacez : une même
              motorisation peut avoir plusieurs montages selon l&apos;année.
            </p>
          </section>
        )}
      </main>

      <SiteFooter />
    </>
  );
}
