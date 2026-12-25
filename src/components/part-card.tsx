import Link from "next/link";
import type { PartView } from "@/lib/catalog";
import { formatMoney } from "@/lib/money";
import { StockBadge } from "./stock-badge";

export function PartCard({ part }: { part: PartView }) {
  const offer = part.bestOffer ?? part.offers[0] ?? null;

  return (
    <article className="flex flex-col rounded-xl bg-white p-4 shadow-sm ring-1 ring-nuit-100 transition hover:ring-nuit-200">
      <Link href={`/piece/${part.slug}`} className="flex-1">
        <p className="text-xs uppercase tracking-wide text-nuit-400">
          {part.brand ?? "Équipementier non précisé"}
        </p>
        <h3 className="mt-1 font-semibold text-nuit-900">{part.name}</h3>
        <p className="reference mt-1 text-sm text-nuit-600">Réf. {part.reference}</p>
        {part.fitments.length > 0 && (
          <p className="mt-2 line-clamp-2 text-xs text-nuit-400">
            Compatible : {part.fitments.slice(0, 2).join(" · ")}
            {part.fitments.length > 2 && ` +${part.fitments.length - 2}`}
          </p>
        )}
      </Link>

      <div className="mt-4 border-t border-nuit-100 pt-3">
        {offer ? (
          <>
            <p className="text-xl font-bold text-nuit-900">
              {formatMoney(offer.price.saleMinor, offer.price.currency)}
            </p>
            <p className="text-xs text-vert-700">Port et douane inclus</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StockBadge offer={offer} />
              <span className="text-xs text-nuit-400">
                {offer.leadTimeMinDays}–{offer.leadTimeMaxDays} jours
              </span>
            </div>
            {part.offers.length > 1 && (
              <p className="mt-2 text-xs text-nuit-600">
                {part.offers.length} fournisseurs comparés
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-nuit-400">
            Aucune offre livrable vers cette destination
          </p>
        )}
      </div>
    </article>
  );
}
