import Link from "next/link";
import { PartCard } from "@/components/part-card";
import { SearchForm } from "@/components/search-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VehiclePicker } from "@/components/vehicle-picker";
import { listCategories, listVehicleMakes, searchParts } from "@/lib/catalog";
import { currentDestination } from "@/lib/session";

export default async function Home() {
  const destination = await currentDestination();
  const [categories, makes, popular] = await Promise.all([
    listCategories(),
    listVehicleMakes(),
    searchParts({
      country: destination.country,
      currency: destination.currency,
      perPage: 4,
    }),
  ]);

  return (
    <>
      <SiteHeader destination={destination} />

      <main className="flex-1">
        <section className="bg-nuit-900 px-4 pb-10 pt-8 text-white">
          <div className="mx-auto max-w-4xl text-center">
            <h1 className="text-2xl font-bold sm:text-4xl">
              La pièce qu&apos;il vous faut, livrée en {destination.name}
            </h1>
            <p className="mt-3 text-nuit-200">
              Prix tout compris : transport et droits de douane déjà dedans. Vous
              commandez ici, le fournisseur confirme et livre.
            </p>

            <div className="mt-6">
              <SearchForm size="large" />
            </div>

            <div className="mt-8 rounded-2xl bg-nuit-800 p-4 text-left">
              <p className="mb-3 text-sm font-medium text-nuit-100">
                Vous ne connaissez pas la référence ? Partez de votre véhicule.
              </p>
              <VehiclePicker
                makes={makes.map((make) => ({
                  id: make.id,
                  name: make.name,
                  models: make.models.map((model) => ({
                    id: model.id,
                    name: model.name,
                    yearFrom: model.yearFrom,
                    yearTo: model.yearTo,
                    engines: model.engines.map((engine) => ({
                      id: engine.id,
                      name: engine.name,
                      fuel: engine.fuel,
                      powerHp: engine.powerHp,
                    })),
                  })),
                }))}
              />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10">
          <h2 className="text-lg font-semibold text-nuit-900">Par catégorie</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <div
                key={category.id}
                className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100"
              >
                <Link
                  href={`/recherche?categorie=${category.slug}`}
                  className="font-semibold text-nuit-900 hover:text-ambre-600"
                >
                  {category.name}
                </Link>
                <ul className="mt-2 space-y-1 text-sm text-nuit-600">
                  {category.children.map((child) => (
                    <li key={child.id}>
                      <Link
                        href={`/recherche?categorie=${child.slug}`}
                        className="hover:text-ambre-600"
                      >
                        {child.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {popular.parts.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pb-10">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold text-nuit-900">
                Pièces disponibles maintenant
              </h2>
              <Link href="/recherche" className="text-sm text-nuit-600 hover:text-ambre-600">
                Tout le catalogue ({popular.total})
              </Link>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {popular.parts.map((part) => (
                <PartCard key={part.id} part={part} />
              ))}
            </div>
          </section>
        )}

        <section className="bg-white py-10">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-lg font-semibold text-nuit-900">Comment ça marche</h2>
            <ol className="mt-4 grid gap-4 sm:grid-cols-3">
              {[
                {
                  titre: "Vous commandez ici",
                  texte:
                    "Le prix affiché est le prix final : pièce, transport et douane compris.",
                },
                {
                  titre: "Le fournisseur confirme",
                  texte:
                    "La commande lui est transmise aussitôt. S'il ne peut pas la servir, vous êtes remboursé.",
                },
                {
                  titre: "Il expédie et livre",
                  texte:
                    "Vous suivez chaque colis depuis votre espace, fournisseur par fournisseur.",
                },
              ].map((etape, index) => (
                <li key={etape.titre} className="rounded-xl bg-nuit-50 p-4">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-nuit-900 font-bold text-ambre-400">
                    {index + 1}
                  </span>
                  <p className="mt-3 font-semibold text-nuit-900">{etape.titre}</p>
                  <p className="mt-1 text-sm text-nuit-600">{etape.texte}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
