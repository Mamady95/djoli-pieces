import { Flash, buttonClass, buttonLightClass, inputClass } from "@/components/back-office";
import { requireRole, supplierIdsFor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { createOfferAction, updateOfferAction } from "../actions";

export const metadata = { title: "Mes pièces" };

export default async function VendorParts({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { msg, err } = await searchParams;
  const user = await requireRole("VENDOR");
  const ids = await supplierIdsFor(user);

  const suppliers = await prisma.supplier.findMany({
    where: ids === "ALL" ? {} : { id: { in: ids } },
    orderBy: { name: "asc" },
  });
  const supplier = suppliers[0];

  if (!supplier) {
    return (
      <>
        <Flash msg={msg} err={err} />
        <p className="rounded-xl bg-white p-6 text-center text-nuit-600 shadow-sm ring-1 ring-nuit-100">
          Aucun compte fournisseur n&apos;est rattaché à votre utilisateur. Contactez
          l&apos;administration Djoli.
        </p>
      </>
    );
  }

  const offers = await prisma.offer.findMany({
    where: { supplierId: { in: suppliers.map((item) => item.id) } },
    include: { product: { include: { category: true } } },
    orderBy: [{ active: "desc" }, { product: { name: "asc" } }],
  });
  const categories = await prisma.category.findMany({ orderBy: { name: "asc" } });

  const label = "text-xs font-medium text-nuit-600";

  return (
    <>
      <Flash msg={msg} err={err} />

      <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
        <h2 className="font-semibold text-nuit-900">Ajouter une pièce</h2>
        <p className="mt-1 text-sm text-nuit-600">
          Indiquez la référence du constructeur ou de l&apos;équipementier. Si elle
          existe déjà au catalogue, votre offre s&apos;y rattache et vos prix sont
          comparés aux autres fournisseurs.
        </p>

        <form action={createOfferAction} className="mt-3 grid gap-3 sm:grid-cols-3">
          <input type="hidden" name="supplierId" value={supplier.id} />
          <div>
            <label className={label}>Référence</label>
            <input name="reference" required className={inputClass} placeholder="90915-YZZE1" />
          </div>
          <div>
            <label className={label}>Désignation</label>
            <input name="name" required className={inputClass} placeholder="Filtre à huile" />
          </div>
          <div>
            <label className={label}>Catégorie</label>
            <select name="categoryId" className={inputClass} defaultValue="">
              <option value="">À classer</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Votre référence interne (facultatif)</label>
            <input name="sku" className={inputClass} />
          </div>
          <div>
            <label className={label}>Votre prix ({supplier.currency})</label>
            <input name="costMinor" type="number" required className={inputClass} />
          </div>
          <div>
            <label className={label}>Quantité en stock</label>
            <input name="stock" type="number" defaultValue={0} className={inputClass} />
          </div>
          <div className="sm:col-span-3">
            <button className={buttonClass}>Mettre en vente</button>
          </div>
        </form>
      </section>

      <h2 className="mt-6 font-semibold text-nuit-900">
        Mes pièces ({offers.filter((offer) => offer.active).length} en vente)
      </h2>

      <div className="mt-3 space-y-2">
        {offers.map((offer) => (
          <form
            key={offer.id}
            action={updateOfferAction}
            className={`flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100 ${
              offer.active ? "" : "opacity-60"
            }`}
          >
            <input type="hidden" name="offerId" value={offer.id} />

            <div className="min-w-50 flex-1">
              <p className="font-medium text-nuit-900">{offer.product.name}</p>
              <p className="reference text-xs text-nuit-400">
                {offer.product.reference} · votre réf. {offer.sku}
                {offer.product.category ? ` · ${offer.product.category.name}` : ""}
              </p>
              <p className="mt-1 text-xs text-nuit-600">
                Prix actuel : {formatMoney(offer.costMinor, offer.currency)}
              </p>
            </div>

            <div>
              <label className={label}>Prix ({offer.currency})</label>
              <input
                name="costMinor"
                type="number"
                defaultValue={offer.costMinor}
                className={inputClass}
              />
            </div>
            <div>
              <label className={label}>Stock</label>
              <input name="stock" type="number" defaultValue={offer.stock} className={inputClass} />
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm text-nuit-700">
              <input type="checkbox" name="active" defaultChecked={offer.active} />
              En vente
            </label>

            <button className={buttonClass}>Enregistrer</button>
            <button name="supprimer" value="1" className={buttonLightClass}>
              Retirer
            </button>
          </form>
        ))}

        {offers.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-nuit-400 shadow-sm ring-1 ring-nuit-100">
            Aucune pièce en vente pour l&apos;instant.
          </p>
        )}
      </div>
    </>
  );
}
