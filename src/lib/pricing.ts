/**
 * Calcul du prix affiché.
 *
 * Décision du cahier des charges (§ 8) : le port et la douane sont INCLUS
 * dans le prix affiché. L'acheteur ne découvre aucun frais à la livraison.
 *
 *   prix = (achat + port + douane) × change × (1 + marge) → arrondi
 *
 * Un prix de vente n'est jamais stocké en base : il se recalcule à chaque
 * affichage, puis se fige au moment de l'ajout au panier et de la commande.
 */

import { applyBps, bpsOf, convert, currency, roundUpToStep } from "./money";

export type MarginScope = "GLOBAL" | "CATEGORY" | "SUPPLIER" | "OFFER";

export type MarginRuleInput = {
  scope: MarginScope;
  marginBps: number;
};

/** Hiérarchie des marges : la règle la plus spécifique l'emporte. */
const SCOPE_PRIORITY: Record<MarginScope, number> = {
  OFFER: 4,
  SUPPLIER: 3,
  CATEGORY: 2,
  GLOBAL: 1,
};

export function resolveMarginBps(
  rules: MarginRuleInput[],
  fallbackBps: number,
): number {
  let best: MarginRuleInput | null = null;
  for (const rule of rules) {
    if (!best || SCOPE_PRIORITY[rule.scope] > SCOPE_PRIORITY[best.scope]) {
      best = rule;
    }
  }
  return best ? best.marginBps : fallbackBps;
}

export type FxQuote = {
  /** 1 unité majeure de la devise fournisseur = `rate` unités de la devise cible. */
  rate: number;
  /** Coussin de sécurité : les devises africaines bougent entre l'encaissement
   *  et le règlement du fournisseur. */
  bufferBps: number;
};

export type PriceInput = {
  /** Prix d'achat chez le fournisseur, en unité mineure de sa devise. */
  costMinor: number;
  costCurrency: string;
  /** Frais de port du fournisseur vers la destination, même devise. */
  shippingMinor: number;
  /** Droits de douane estimés, appliqués au couple (achat + port). */
  dutyRateBps: number;
  /** Frais fixes de dédouanement, exprimés dans la devise d'affichage. */
  dutyFixedMinor?: number;
  marginBps: number;
  targetCurrency: string;
  /** Null si fournisseur et affichage partagent la même devise. */
  fx?: FxQuote | null;
};

export type PriceBreakdown = {
  /** Prix unitaire affiché, arrondi, en unité mineure de la devise cible. */
  saleMinor: number;
  currency: string;
  /** Détail converti dans la devise d'affichage, pour la transparence. */
  costMinor: number;
  shippingMinor: number;
  dutyMinor: number;
  marginMinor: number;
  roundingMinor: number;
  /** Taux réellement appliqué, coussin compris. Utile pour l'audit. */
  effectiveRate: number;
};

export function computePrice(input: PriceInput): PriceBreakdown {
  const target = currency(input.targetCurrency);
  const sameCurrency =
    input.costCurrency.toUpperCase() === input.targetCurrency.toUpperCase();

  if (!sameCurrency && !input.fx) {
    throw new Error(
      `Taux de change manquant : ${input.costCurrency} → ${input.targetCurrency}`,
    );
  }

  // Coussin de sécurité appliqué au taux, pas au prix : il protège la marge
  // contre la variation du change, il n'est pas une marge supplémentaire.
  const effectiveRate = sameCurrency
    ? 1
    : (input.fx!.rate * (10_000 + input.fx!.bufferBps)) / 10_000;

  const toTarget = (minor: number) =>
    sameCurrency
      ? minor
      : convert(minor, input.costCurrency, input.targetCurrency, effectiveRate);

  const costMinor = toTarget(input.costMinor);
  const shippingMinor = toTarget(input.shippingMinor);
  const landedMinor = costMinor + shippingMinor;

  const dutyMinor =
    bpsOf(landedMinor, input.dutyRateBps) + (input.dutyFixedMinor ?? 0);

  const beforeMargin = landedMinor + dutyMinor;
  const withMargin = applyBps(beforeMargin, input.marginBps);
  const marginMinor = withMargin - beforeMargin;

  const saleMinor = roundUpToStep(withMargin, target.roundingStep);

  return {
    saleMinor,
    currency: target.code,
    costMinor,
    shippingMinor,
    dutyMinor,
    marginMinor,
    roundingMinor: saleMinor - withMargin,
    effectiveRate,
  };
}

/**
 * Marge réellement réalisée sur une ligne de commande, calculée à partir des
 * montants historisés. Sert au back-office : la marge théorique du jour de
 * l'achat n'est pas celle que donnent les taux d'aujourd'hui.
 */
export function realisedMarginMinor(
  salePriceMinor: number,
  costMinor: number,
  costCurrency: string,
  saleCurrency: string,
  rateAtPurchase: number,
): number {
  const cost =
    costCurrency.toUpperCase() === saleCurrency.toUpperCase()
      ? costMinor
      : convert(costMinor, costCurrency, saleCurrency, rateAtPurchase);
  return salePriceMinor - cost;
}
