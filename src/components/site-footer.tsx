import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-nuit-900 text-nuit-200">
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-8 text-sm">
        <p className="font-semibold text-white">Djoli Pièces</p>
        <p className="max-w-2xl">
          Portail de pièces détachées pour véhicules. Les pièces sont expédiées et
          livrées par les fournisseurs partenaires. Les prix affichés comprennent le
          transport et les droits de douane estimés : rien n&apos;est réclamé en plus à
          la livraison.
        </p>
        <p className="text-xs text-nuit-400">
          Les délais sont donnés en jours ouvrés et dépendent du fournisseur et de la
          destination.
        </p>
        <p className="pt-2 text-xs text-nuit-400">
          <Link href="/connexion" className="hover:text-ambre-400">
            Espace vendeurs et administration
          </Link>
        </p>
      </div>
    </footer>
  );
}
