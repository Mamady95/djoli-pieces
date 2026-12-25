import Link from "next/link";
import { PartCard } from "@/components/part-card";
import { SearchForm } from "@/components/search-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VehiclePicker } from "@/components/vehicle-picker";
import { listCategories, listVehicleMakes, searchParts } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { currentDestination } from "@/lib/session";

export const metadata = { title: "Catalogue" };

type SearchPageProps = {
  searchParams: Promise<{
    q?: string;
    categorie?: string;
    moteur?: string;
    page?: string;
    vehicule?: string;
  }>;
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const destination = await currentDestination();
  const page = Number.parseInt(params.page ?? "1", 10) || 1;

  const [categories, results, engine] = await Promise.all([
    listCategories(),
    searchParts({
      query: params.q,
      categorySlug: params.categorie,
      engineId: params.moteur,
      country: destination.country,
      currency: destination.currency,
      page,
    }),
    params.moteur
      ? prisma.vehicleEngine.findUnique({
          where: { id: params.moteur },
          include: { model: { include: { make: true } } },
        })
      : null,
  ]);

  const showVehiclePicker = params.vehicule === "1" || (!params.q && !params.categorie && !engine);
  const makes = showVehiclePicker ? await listVehicleMakes() : [];
  const pageCount = Math.max(1, Math.ceil(results.total / results.perPage));

  const buildHref = (next: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    const merged = {
      q: params.q,
      categorie: params.categorie,
      moteur: params.moteur,
      ...next,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (value) query.set(key, value);
    }
    const suffix = query.toString();
    return suffix ? `/recherche?${suffix}` : "/recherche";
  };

  return (
    <>
      <SiteHeader destination={destination} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <SearchForm defaultQuery={params.q} />

        {showVehiclePicker && makes.length > 0 && (
          <div className="mt-4 rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
            <p className="mb-3 text-sm font-medium text-nuit-900">
              Filtrer par véhicule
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
                  engines: model.engines.map((item) => ({
                    id: item.id,
                    name: item.name,
                    fuel: item.fuel,
                    powerHp: item.powerHp,
                  })),
                })),
              }))}
            />
          </div>
        )}

        {engine && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-nuit-900 px-3 py-1.5 text-sm text-white">
            {engine.model.make.name} {engine.model.name} · {engine.name}
            <Link href={buildHref({ moteur: undefined })} className="text-ambre-400">
              retirer
            </Link>
          </p>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[220px_1fr]">
          <aside>
            <p className="text-sm font-semibold text-nuit-900">Catégories</p>
            <ul className="mt-2 space-y-1 text-sm">
              <li>
                <Link
                  href={buildHref({ categorie: undefined })}
                  className={!params.categorie ? "font-semibold text-ambre-600" : "text-nuit-600"}
                >
                  Toutes
                </Link>
              </li>
              {categories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={buildHref({ categorie: category.slug })}
                    className={
                      params.categorie === category.slug
                        ? "font-semibold text-ambre-600"
                        : "text-nuit-600 hover:text-nuit-900"
                    }
                  >
                    {category.name}
                  </Link>
                  <ul className="ml-3 mt-1 space-y-1">
                    {category.children.map((child) => (
                      <li key={child.id}>
                        <Link
                          href={buildHref({ categorie: child.slug })}
                          className={
                            params.categorie === child.slug
                              ? "font-semibold text-ambre-600"
                              : "text-nuit-400 hover:text-nuit-900"
                          }
                        >
                          {child.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </aside>

          <section>
            <p className="text-sm text-nuit-600">
              {results.total} pièce{results.total > 1 ? "s" : ""} livrable
              {results.total > 1 ? "s" : ""} en {destination.name}
            </p>

            {results.parts.length === 0 ? (
              <div className="mt-4 rounded-xl bg-white p-6 text-center shadow-sm ring-1 ring-nuit-100">
                <p className="font-semibold text-nuit-900">Aucune pièce trouvée</p>
                <p className="mt-2 text-sm text-nuit-600">
                  Essayez une autre référence, ou cherchez par véhicule. Si la pièce
                  n&apos;est pas au catalogue, elle peut être commandée sur demande.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {results.parts.map((part) => (
                  <PartCard key={part.id} part={part} />
                ))}
              </div>
            )}

            {pageCount > 1 && (
              <nav className="mt-6 flex items-center justify-center gap-2 text-sm">
                {page > 1 && (
                  <Link
                    href={buildHref({ page: String(page - 1) })}
                    className="rounded-lg bg-white px-3 py-2 ring-1 ring-nuit-200"
                  >
                    Précédent
                  </Link>
                )}
                <span className="text-nuit-600">
                  Page {page} sur {pageCount}
                </span>
                {page < pageCount && (
                  <Link
                    href={buildHref({ page: String(page + 1) })}
                    className="rounded-lg bg-white px-3 py-2 ring-1 ring-nuit-200"
                  >
                    Suivant
                  </Link>
                )}
              </nav>
            )}
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
