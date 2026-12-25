import type { OfferView } from "@/lib/catalog";

/**
 * Affichage de la disponibilité.
 *
 * Règle du cahier des charges (§ 7) : on n'annonce jamais un chiffre faux.
 * Un stock plafonné par le fournisseur devient « 10+ », et une quantité trop
 * ancienne devient « à confirmer » plutôt que « en stock ».
 */
export function StockBadge({ offer }: { offer: OfferView }) {
  if (offer.stock <= 0) {
    return <Badge tone="muted">Épuisée</Badge>;
  }
  if (!offer.stockFresh) {
    return <Badge tone="warn">Disponibilité à confirmer</Badge>;
  }
  if (offer.stockCapped) {
    return <Badge tone="ok">{offer.stock}+ en stock</Badge>;
  }
  if (offer.stock <= 5) {
    return <Badge tone="warn">Plus que {offer.stock}</Badge>;
  }
  return <Badge tone="ok">En stock ({offer.stock})</Badge>;
}

function Badge({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "muted";
  children: React.ReactNode;
}) {
  const tones = {
    ok: "bg-vert-50 text-vert-700 ring-vert-600/20",
    warn: "bg-ambre-50 text-ambre-600 ring-ambre-500/30",
    muted: "bg-nuit-100 text-nuit-600 ring-nuit-200",
  } as const;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
