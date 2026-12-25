import Link from "next/link";
import { removeItemAction, updateQuantityAction } from "@/app/actions";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { describeLead, getCart } from "@/lib/cart";
import { formatMoney } from "@/lib/money";
import { currentDestination } from "@/lib/session";

export const metadata = { title: "Panier" };

export default async function CartPage() {
  const destination = await currentDestination();
  const cart = await getCart(destination);

  return (
    <>
      <SiteHeader destination={destination} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <h1 className="text-2xl font-bold text-nuit-900">Votre panier</h1>

        {!cart ? (
          <div className="mt-6 rounded-xl bg-white p-6 text-center shadow-sm ring-1 ring-nuit-100">
            <p className="text-nuit-600">Votre panier est vide.</p>
            <Link
              href="/recherche"
              className="mt-4 inline-block rounded-lg bg-nuit-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Parcourir le catalogue
            </Link>
          </div>
        ) : (
          <>
            {cart.priceChanges.length > 0 && (
              <div className="mt-4 rounded-xl bg-ambre-50 p-4 text-sm ring-1 ring-ambre-500/30">
                <p className="font-semibold text-ambre-600">
                  Le prix a changé depuis votre ajout
                </p>
                <ul className="mt-2 space-y-1 text-nuit-700">
                  {cart.priceChanges.map((change) => (
                    <li key={change.name}>
                      {change.name} : {formatMoney(change.from, cart.currency)} →{" "}
                      {formatMoney(change.to, cart.currency)}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-nuit-600">
                  Le prix fournisseur a bougé. Retirez puis rajoutez la pièce pour
                  reprendre le prix du jour.
                </p>
              </div>
            )}

            <p className="mt-4 text-sm text-nuit-600">
              Votre commande est répartie entre {cart.groups.length} fournisseur
              {cart.groups.length > 1 ? "s" : ""} : chacun expédie et livre sa partie,
              avec son propre délai.
            </p>

            <div className="mt-4 space-y-4">
              {cart.groups.map((group) => (
                <section
                  key={group.supplierId}
                  className="rounded-xl bg-white shadow-sm ring-1 ring-nuit-100"
                >
                  <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-nuit-100 px-4 py-3">
                    <p className="font-semibold text-nuit-900">{group.supplierName}</p>
                    <p className="text-sm text-nuit-600">
                      Livraison {describeLead(group.leadTimeMinDays, group.leadTimeMaxDays)}
                    </p>
                  </header>

                  <ul className="divide-y divide-nuit-100">
                    {group.lines.map((line) => (
                      <li key={line.itemId} className="flex flex-wrap gap-3 px-4 py-3">
                        <div className="flex-1">
                          <Link
                            href={`/piece/${line.slug}`}
                            className="font-medium text-nuit-900 hover:text-ambre-600"
                          >
                            {line.name}
                          </Link>
                          <p className="reference text-xs text-nuit-400">
                            Réf. {line.reference}
                            {line.variantLabel ? ` · ${line.variantLabel}` : ""}
                          </p>
                          <p className="mt-1 text-sm text-nuit-600">
                            {formatMoney(line.unitMinor, line.currency)} l&apos;unité
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <form action={updateQuantityAction} className="flex items-center gap-1">
                            <input type="hidden" name="itemId" value={line.itemId} />
                            <label className="sr-only" htmlFor={`q-${line.itemId}`}>
                              Quantité
                            </label>
                            <input
                              id={`q-${line.itemId}`}
                              type="number"
                              name="quantity"
                              min={1}
                              max={Math.max(1, line.stock)}
                              defaultValue={line.quantity}
                              className="w-16 rounded-lg px-2 py-1.5 text-sm ring-1 ring-nuit-200"
                            />
                            <button
                              type="submit"
                              className="rounded-lg px-2 py-1.5 text-xs text-nuit-600 ring-1 ring-nuit-200 hover:bg-nuit-50"
                            >
                              Mettre à jour
                            </button>
                          </form>

                          <form action={removeItemAction}>
                            <input type="hidden" name="itemId" value={line.itemId} />
                            <button
                              type="submit"
                              className="rounded-lg px-2 py-1.5 text-xs text-brique-600 hover:bg-brique-50"
                            >
                              Retirer
                            </button>
                          </form>
                        </div>

                        <p className="w-full text-right font-semibold text-nuit-900 sm:w-auto">
                          {formatMoney(line.lineMinor, line.currency)}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <footer className="flex justify-between px-4 py-3 text-sm text-nuit-600">
                    <span>Sous-total {group.supplierName}</span>
                    <span className="font-semibold text-nuit-900">
                      {formatMoney(group.subtotalMinor, cart.currency)}
                    </span>
                  </footer>
                </section>
              ))}
            </div>

            <div className="mt-6 rounded-xl bg-nuit-900 p-5 text-white">
              <div className="flex items-baseline justify-between">
                <span className="text-nuit-200">
                  Total ({cart.itemCount} pièce{cart.itemCount > 1 ? "s" : ""})
                </span>
                <span className="text-2xl font-bold">
                  {formatMoney(cart.totalMinor, cart.currency)}
                </span>
              </div>
              <p className="mt-1 text-sm text-nuit-200">
                Transport et droits de douane compris. Rien à payer en plus à la
                livraison.
              </p>
              <Link
                href="/commande"
                className="mt-4 block rounded-lg bg-ambre-400 px-4 py-3 text-center font-semibold text-nuit-900 hover:bg-ambre-500"
              >
                Passer la commande
              </Link>
            </div>
          </>
        )}
      </main>

      <SiteFooter />
    </>
  );
}
