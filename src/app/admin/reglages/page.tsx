import { Flash, buttonClass, inputClass } from "@/components/back-office";
import { prisma } from "@/lib/db";
import { DESTINATIONS } from "@/lib/destinations";
import { saveDutyAction, saveFxAction, saveMarginAction } from "../actions";

export const metadata = { title: "Réglages" };

export default async function AdminSettings({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { msg, err } = await searchParams;
  const [fxRates, dutyRules, marginRules, categories] = await Promise.all([
    prisma.fxRate.findMany({ orderBy: [{ base: "asc" }, { quote: "asc" }] }),
    prisma.dutyRule.findMany({
      include: { category: true },
      orderBy: [{ country: "asc" }],
    }),
    prisma.marginRule.findMany({
      include: { category: true, supplier: true },
      orderBy: { scope: "asc" },
    }),
    prisma.category.findMany({ orderBy: { name: "asc" } }),
  ]);

  const label = "text-xs font-medium text-nuit-600";
  const SCOPES: Record<string, string> = {
    GLOBAL: "Règle générale",
    CATEGORY: "Par catégorie",
    SUPPLIER: "Par fournisseur",
    OFFER: "Par offre",
  };

  return (
    <>
      <Flash msg={msg} err={err} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
          <h2 className="font-semibold text-nuit-900">Taux de change</h2>
          <p className="mt-1 text-sm text-nuit-600">
            Le coussin protège la marge entre l&apos;encaissement et le règlement du
            fournisseur. Sans taux, une offre en devise étrangère est masquée plutôt
            qu&apos;affichée à un prix inventé.
          </p>

          <table className="mt-3 w-full text-sm">
            <tbody>
              {fxRates.map((rate) => (
                <tr key={rate.id} className="border-t border-nuit-100">
                  <td className="py-2 font-medium text-nuit-900">
                    {rate.base} → {rate.quote}
                  </td>
                  <td className="py-2 text-nuit-700">{String(rate.rate)}</td>
                  <td className="py-2 text-nuit-600">
                    coussin {(rate.bufferBps / 100).toFixed(1)} %
                  </td>
                  <td className="py-2 text-xs text-nuit-400">
                    {rate.fetchedAt.toLocaleDateString("fr-FR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <form action={saveFxAction} className="mt-4 grid gap-2 sm:grid-cols-5">
            <input name="base" placeholder="USD" className={inputClass} />
            <input name="quote" placeholder="GNF" className={inputClass} />
            <input name="rate" placeholder="8600" className={inputClass} />
            <input name="bufferBps" placeholder="400" className={inputClass} />
            <button className={buttonClass}>Enregistrer</button>
          </form>
        </section>

        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
          <h2 className="font-semibold text-nuit-900">Droits de douane</h2>
          <p className="mt-1 text-sm text-nuit-600">
            Inclus dans le prix affiché. Ils ne s&apos;appliquent qu&apos;aux pièces
            importées : un vendeur qui livre son propre pays n&apos;en porte pas.
          </p>

          <table className="mt-3 w-full text-sm">
            <tbody>
              {dutyRules.map((rule) => (
                <tr key={rule.id} className="border-t border-nuit-100">
                  <td className="py-2 font-medium text-nuit-900">{rule.country}</td>
                  <td className="py-2 text-nuit-600">
                    {rule.category?.name ?? "toutes catégories"}
                  </td>
                  <td className="py-2 text-nuit-700">{(rule.rateBps / 100).toFixed(2)} %</td>
                </tr>
              ))}
            </tbody>
          </table>

          <form action={saveDutyAction} className="mt-4 grid gap-2 sm:grid-cols-4">
            <select name="country" className={inputClass} defaultValue="">
              <option value="">Pays…</option>
              {DESTINATIONS.map((destination) => (
                <option key={destination.country} value={destination.country}>
                  {destination.country}
                </option>
              ))}
            </select>
            <select name="categoryId" className={inputClass} defaultValue="">
              <option value="">Toutes catégories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <input name="rateBps" placeholder="2000 = 20 %" className={inputClass} />
            <button className={buttonClass}>Enregistrer</button>
          </form>
        </section>

        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100 lg:col-span-2">
          <h2 className="font-semibold text-nuit-900">Marges</h2>
          <p className="mt-1 text-sm text-nuit-600">
            La règle la plus spécifique l&apos;emporte : offre, puis fournisseur, puis
            catégorie, puis règle générale.
          </p>

          <div className="mt-3 space-y-2">
            {marginRules.map((rule) => (
              <form
                key={rule.id}
                action={saveMarginAction}
                className="flex flex-wrap items-center gap-3 border-t border-nuit-100 pt-2"
              >
                <input type="hidden" name="marginRuleId" value={rule.id} />
                <span className="w-40 text-sm font-medium text-nuit-900">
                  {SCOPES[rule.scope] ?? rule.scope}
                </span>
                <span className="flex-1 text-sm text-nuit-600">
                  {rule.category?.name ?? rule.supplier?.name ?? "toutes les offres"}
                </span>
                <div>
                  <label className={label}>Points de base</label>
                  <input
                    name="marginBps"
                    type="number"
                    defaultValue={rule.marginBps}
                    className={inputClass}
                  />
                </div>
                <span className="text-sm text-nuit-600">
                  = {(rule.marginBps / 100).toFixed(2)} %
                </span>
                <button className={buttonClass}>Enregistrer</button>
              </form>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
