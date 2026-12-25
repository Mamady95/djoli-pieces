import { notFound } from "next/navigation";
import {
  Flash,
  StatusPill,
  buttonClass,
  buttonLightClass,
  inputClass,
} from "@/components/back-office";
import { prisma } from "@/lib/db";
import { CURRENCIES, formatMoney } from "@/lib/money";
import { DESTINATIONS } from "@/lib/destinations";
import { lastSyncs } from "@/lib/sync";
import {
  runSyncAction,
  saveCredentialsAction,
  saveZoneAction,
  updateSupplierAction,
} from "../../actions";

export const metadata = { title: "Fournisseur" };

export default async function AdminSupplierDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { id } = await params;
  const { msg, err } = await searchParams;

  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: {
      zones: { orderBy: { country: "asc" } },
      credentials: { select: { key: true, updatedAt: true } },
      owner: true,
    },
  });
  if (!supplier) notFound();

  const { recent, lastCatalog, lastStock } = await lastSyncs(supplier.id);
  const label = "text-xs font-medium text-nuit-600";

  return (
    <>
      <Flash msg={msg} err={err} />

      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-xl font-bold text-nuit-900">{supplier.name}</h1>
        <div className="flex gap-2">
          <StatusPill label={supplier.type} />
          <StatusPill label={supplier.status} tone={supplier.status === "ACTIVE" ? "ok" : "attente"} />
        </div>
      </header>
      {supplier.notes && <p className="mt-2 text-sm text-nuit-600">{supplier.notes}</p>}

      {supplier.simulationMode && (
        <p className="mt-3 rounded-xl bg-ambre-50 px-4 py-3 text-sm text-ambre-600 ring-1 ring-ambre-500/30">
          <strong>Mode simulation actif.</strong> Le connecteur parle à un faux serveur
          CJ : le catalogue, les stocks et les commandes transmises sont inventés. À
          couper dès que la vraie clé d&apos;API est saisie.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
          <h2 className="font-semibold text-nuit-900">Réglages</h2>
          <form action={updateSupplierAction} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="supplierId" value={supplier.id} />
            <div>
              <label className={label}>Statut</label>
              <select name="status" defaultValue={supplier.status} className={inputClass}>
                {["DRAFT", "PENDING", "ACTIVE", "SUSPENDED"].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Expédie depuis (pays)</label>
              <input name="originCountry" defaultValue={supplier.originCountry} className={inputClass} />
            </div>
            <div>
              <label className={label}>Marge par défaut (points de base)</label>
              <input
                name="defaultMarginBps"
                type="number"
                defaultValue={supplier.defaultMarginBps}
                className={inputClass}
              />
              <p className="mt-1 text-xs text-nuit-400">
                {(supplier.defaultMarginBps / 100).toFixed(2)} % — 3500 = 35 %
              </p>
            </div>
            <div>
              <label className={label}>Délai de préparation (jours)</label>
              <input
                name="processingDays"
                type="number"
                defaultValue={supplier.processingDays}
                className={inputClass}
              />
            </div>
            <div>
              <label className={label}>Quota catalogue (heures min.)</label>
              <input
                name="catalogSyncMinHours"
                type="number"
                defaultValue={supplier.catalogSyncMinHours}
                className={inputClass}
              />
            </div>
            <div>
              <label className={label}>Quota stocks (minutes min.)</label>
              <input
                name="stockSyncMinMinutes"
                type="number"
                defaultValue={supplier.stockSyncMinMinutes}
                className={inputClass}
              />
            </div>
            <div>
              <label className={label}>Plafond de stock affiché</label>
              <input
                name="stockDisplayCap"
                type="number"
                defaultValue={supplier.stockDisplayCap ?? ""}
                placeholder="vide = pas de plafond"
                className={inputClass}
              />
              <p className="mt-1 text-xs text-nuit-400">
                Inter Cars plafonne à 10 : au-delà, le portail affiche « 10+ ».
              </p>
            </div>
            <div>
              <label className={label}>WhatsApp</label>
              <input
                name="contactWhatsapp"
                defaultValue={supplier.contactWhatsapp ?? ""}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2 rounded-lg bg-nuit-50 p-3">
              <label className="flex items-start gap-2 text-sm text-nuit-900">
                <input
                  type="checkbox"
                  name="simulationMode"
                  defaultChecked={supplier.simulationMode}
                  className="mt-1"
                />
                <span>
                  <span className="font-medium">Mode simulation</span>
                  <span className="block text-xs text-nuit-600">
                    Répond à la place de l&apos;API du fournisseur, sans clé, pour
                    éprouver le flux complet. Les données produites sont fausses et
                    signalées comme telles.
                  </span>
                </span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <button className={buttonClass}>Enregistrer</button>
            </div>
          </form>
        </section>

        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
          <h2 className="font-semibold text-nuit-900">Identifiants d&apos;API</h2>
          <p className="mt-1 text-sm text-nuit-600">
            Chiffrés en AES-256-GCM avant enregistrement. Ils ne sont jamais réaffichés.
          </p>

          <ul className="mt-3 space-y-1 text-sm">
            {supplier.credentials.length === 0 && (
              <li className="text-nuit-400">Aucun identifiant enregistré.</li>
            )}
            {supplier.credentials.map((credential) => (
              <li key={credential.key} className="flex justify-between text-nuit-700">
                <span className="reference">{credential.key}</span>
                <span className="text-nuit-400">
                  enregistré le {credential.updatedAt.toLocaleDateString("fr-FR")}
                </span>
              </li>
            ))}
          </ul>

          {supplier.type !== "MANUAL" && (
            <form action={saveCredentialsAction} className="mt-4 space-y-3">
              <input type="hidden" name="supplierId" value={supplier.id} />
              {supplier.type === "CJ" ? (
                <>
                  <div>
                    <label className={label}>E-mail du compte CJ</label>
                    <input name="email" className={inputClass} autoComplete="off" />
                  </div>
                  <div>
                    <label className={label}>Clé d&apos;API CJ</label>
                    <input name="api_key" type="password" className={inputClass} autoComplete="off" />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className={label}>Client ID</label>
                    <input name="client_id" className={inputClass} autoComplete="off" />
                  </div>
                  <div>
                    <label className={label}>Client Secret</label>
                    <input
                      name="client_secret"
                      type="password"
                      className={inputClass}
                      autoComplete="off"
                    />
                  </div>
                </>
              )}
              <button className={buttonClass}>Enregistrer les identifiants</button>
            </form>
          )}
        </section>

        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
          <h2 className="font-semibold text-nuit-900">Destinations desservies</h2>
          <p className="mt-1 text-sm text-nuit-600">
            Un pays absent d&apos;ici ne verra jamais les pièces de ce fournisseur.
          </p>

          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-nuit-600">
              <tr>
                <th className="py-1">Pays</th>
                <th className="py-1">Port</th>
                <th className="py-1">Délai</th>
                <th className="py-1"></th>
              </tr>
            </thead>
            <tbody>
              {supplier.zones.map((zone) => (
                <tr key={zone.id} className="border-t border-nuit-100">
                  <td className="py-2">
                    {zone.country} {!zone.active && <span className="text-nuit-400">(inactive)</span>}
                  </td>
                  <td className="py-2">{formatMoney(zone.shippingMinor, supplier.currency)}</td>
                  <td className="py-2">
                    {zone.leadTimeMinDays}–{zone.leadTimeMaxDays} j
                  </td>
                  <td className="py-2 text-right">
                    <form action={saveZoneAction}>
                      <input type="hidden" name="supplierId" value={supplier.id} />
                      <input type="hidden" name="country" value={zone.country} />
                      <input type="hidden" name="supprimer" value="1" />
                      <button className="text-xs text-brique-600 hover:underline">Retirer</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <form action={saveZoneAction} className="mt-4 grid gap-2 sm:grid-cols-5">
            <input type="hidden" name="supplierId" value={supplier.id} />
            <select name="country" className={inputClass} defaultValue="">
              <option value="">Pays…</option>
              {DESTINATIONS.map((destination) => (
                <option key={destination.country} value={destination.country}>
                  {destination.country} — {destination.name}
                </option>
              ))}
            </select>
            <input name="shippingMinor" type="number" placeholder="Port" className={inputClass} />
            <input name="leadTimeMinDays" type="number" placeholder="Min (j)" className={inputClass} />
            <input name="leadTimeMaxDays" type="number" placeholder="Max (j)" className={inputClass} />
            <button className={buttonClass}>Ajouter</button>
          </form>
          <p className="mt-2 text-xs text-nuit-400">
            Le port se saisit dans la plus petite unité de {supplier.currency} :{" "}
            {CURRENCIES[supplier.currency]?.exponent === 0
              ? "l'unité entière (850 = 850)"
              : "le centième (850 = 8,50)"}
            .
          </p>
        </section>

        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
          <h2 className="font-semibold text-nuit-900">Synchronisation</h2>
          <p className="mt-1 text-sm text-nuit-600">
            Catalogue : {lastCatalog ? lastCatalog.startedAt.toLocaleString("fr-FR") : "jamais"} ·
            Stocks : {lastStock ? lastStock.startedAt.toLocaleString("fr-FR") : "jamais"}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <form action={runSyncAction}>
              <input type="hidden" name="supplierId" value={supplier.id} />
              <input type="hidden" name="type" value="CATALOG" />
              <button className={buttonClass}>Synchroniser le catalogue</button>
            </form>
            <form action={runSyncAction}>
              <input type="hidden" name="supplierId" value={supplier.id} />
              <input type="hidden" name="type" value="STOCK" />
              <button className={buttonLightClass}>Rafraîchir les stocks</button>
            </form>
          </div>

          <ul className="mt-4 space-y-1 text-xs">
            {recent.slice(0, 8).map((job) => (
              <li key={job.id} className="flex justify-between gap-2 text-nuit-600">
                <span>
                  {job.startedAt.toLocaleString("fr-FR")} · {job.type}
                </span>
                <span>
                  {job.status} · {job.itemsChanged}/{job.itemsSeen} · {job.requestsUsed} appel(s)
                </span>
              </li>
            ))}
            {recent.length === 0 && <li className="text-nuit-400">Aucune synchronisation.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
