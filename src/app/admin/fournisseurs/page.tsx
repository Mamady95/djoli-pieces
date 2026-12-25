import Link from "next/link";
import { Flash, StatusPill } from "@/components/back-office";
import { prisma } from "@/lib/db";

export const metadata = { title: "Fournisseurs" };

export default async function AdminSuppliers({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const { msg, err } = await searchParams;
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    include: {
      zones: { where: { active: true } },
      credentials: { select: { key: true } },
      _count: { select: { offers: true, supplierOrders: true } },
    },
  });

  return (
    <>
      <Flash msg={msg} err={err} />

      <div className="space-y-3">
        {suppliers.map((supplier) => {
          const aBesoinDeCles = supplier.type !== "MANUAL";
          const aDesCles = supplier.credentials.some((credential) => credential.key === "api_key");
          return (
            <article key={supplier.id} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <Link
                  href={`/admin/fournisseurs/${supplier.id}`}
                  className="text-lg font-semibold text-nuit-900 hover:text-ambre-600"
                >
                  {supplier.name}
                </Link>
                <div className="flex gap-2">
                  {supplier.simulationMode && <StatusPill label="simulation" tone="attente" />}
                  <StatusPill label={supplier.type} />
                  <StatusPill
                    label={supplier.status}
                    tone={supplier.status === "ACTIVE" ? "ok" : "attente"}
                  />
                </div>
              </div>

              <p className="mt-2 text-sm text-nuit-600">
                Expédie depuis {supplier.originCountry} · {supplier._count.offers} offre(s) ·{" "}
                {supplier._count.supplierOrders} sous-commande(s) · marge par défaut{" "}
                {(supplier.defaultMarginBps / 100).toFixed(1)} %
              </p>

              <p className="mt-1 text-sm text-nuit-600">
                Dessert :{" "}
                {supplier.zones.length > 0
                  ? supplier.zones.map((zone) => zone.country).join(", ")
                  : "aucune destination"}
              </p>

              {supplier.simulationMode && (
                <p className="mt-2 rounded-lg bg-ambre-50 px-3 py-2 text-sm text-ambre-600">
                  Mode simulation : catalogue, stocks et commandes sont inventés par un
                  faux serveur, pas lus chez le fournisseur.
                </p>
              )}

              {aBesoinDeCles && !aDesCles && !supplier.simulationMode && (
                <p className="mt-2 rounded-lg bg-ambre-50 px-3 py-2 text-sm text-ambre-600">
                  Identifiants d&apos;API manquants : ni synchronisation ni transmission
                  automatique des commandes.
                </p>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
