import { redirect } from "next/navigation";
import { placeOrderAction } from "@/app/actions";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getCart } from "@/lib/cart";
import { formatMoney } from "@/lib/money";
import { currentDestination } from "@/lib/session";

export const metadata = { title: "Commande" };

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { erreur } = await searchParams;
  const destination = await currentDestination();
  const cart = await getCart(destination);
  if (!cart) redirect("/panier");

  const field =
    "w-full rounded-lg bg-white px-3 py-2.5 text-sm ring-1 ring-nuit-200 focus:ring-2 focus:ring-ambre-400";

  return (
    <>
      <SiteHeader destination={destination} />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="text-2xl font-bold text-nuit-900">Où livrer votre commande ?</h1>

        {erreur && (
          <p className="mt-4 rounded-xl bg-brique-50 px-4 py-3 text-sm text-brique-600 ring-1 ring-brique-600/20">
            {erreur}
          </p>
        )}

        <form action={placeOrderAction} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fullName" className="text-sm font-medium text-nuit-900">
                Nom complet
              </label>
              <input id="fullName" name="fullName" required className={`mt-1 ${field}`} />
            </div>
            <div>
              <label htmlFor="phone" className="text-sm font-medium text-nuit-900">
                Téléphone (WhatsApp si possible)
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                placeholder="+224 6XX XX XX XX"
                className={`mt-1 ${field}`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="city" className="text-sm font-medium text-nuit-900">
                Ville
              </label>
              <input id="city" name="city" required className={`mt-1 ${field}`} />
            </div>
            <div>
              <label htmlFor="email" className="text-sm font-medium text-nuit-900">
                E-mail (facultatif)
              </label>
              <input id="email" name="email" type="email" className={`mt-1 ${field}`} />
            </div>
          </div>

          <div>
            <label htmlFor="line1" className="text-sm font-medium text-nuit-900">
              Quartier et adresse
            </label>
            <input id="line1" name="line1" required className={`mt-1 ${field}`} />
          </div>

          <div>
            <label htmlFor="instructions" className="text-sm font-medium text-nuit-900">
              Repère pour le livreur (facultatif)
            </label>
            <input
              id="instructions"
              name="instructions"
              placeholder="En face de la station, 2e étage…"
              className={`mt-1 ${field}`}
            />
          </div>

          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
            <div className="flex items-baseline justify-between">
              <span className="text-nuit-600">
                Total ({cart.itemCount} pièce{cart.itemCount > 1 ? "s" : ""})
              </span>
              <span className="text-xl font-bold text-nuit-900">
                {formatMoney(cart.totalMinor, cart.currency)}
              </span>
            </div>
            <p className="mt-2 text-sm text-nuit-600">
              Le paiement en ligne n&apos;est pas encore ouvert. Votre commande est
              enregistrée et transmise au fournisseur, et nous vous contactons sur ce
              numéro pour le règlement.
            </p>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-ambre-400 px-4 py-3 font-semibold text-nuit-900 hover:bg-ambre-500"
          >
            Valider la commande
          </button>
        </form>
      </main>

      <SiteFooter />
    </>
  );
}
