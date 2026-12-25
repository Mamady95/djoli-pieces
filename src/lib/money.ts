/**
 * Monnaie.
 *
 * Tous les montants du portail sont des entiers en unité mineure de leur
 * devise. Les devises africaines visées en premier (GNF, XOF, XAF) n'ont pas
 * de décimales : 239000 vaut 239 000 GNF, pas 2 390,00.
 *
 * On ne manipule jamais un prix en nombre à virgule : 0.1 + 0.2 n'a pas sa
 * place dans un panier.
 */

export type CurrencyConfig = {
  code: string;
  /** Nombre de décimales : 0 pour le GNF, 2 pour l'euro. */
  exponent: number;
  /**
   * Pas d'arrondi commercial, en unité mineure. Un prix converti depuis le
   * dollar tombe sur des chiffres impossibles à afficher (238 417 GNF) : on
   * arrondit au pas supérieur pour obtenir un prix lisible.
   */
  roundingStep: number;
  symbol: string;
  /** Position du symbole dans l'affichage. */
  symbolPosition: "before" | "after";
};

export const CURRENCIES: Record<string, CurrencyConfig> = {
  // Afrique — marché de lancement
  GNF: { code: "GNF", exponent: 0, roundingStep: 1000, symbol: "GNF", symbolPosition: "after" },
  XOF: { code: "XOF", exponent: 0, roundingStep: 100, symbol: "FCFA", symbolPosition: "after" },
  XAF: { code: "XAF", exponent: 0, roundingStep: 100, symbol: "FCFA", symbolPosition: "after" },
  NGN: { code: "NGN", exponent: 2, roundingStep: 10000, symbol: "₦", symbolPosition: "before" },
  GHS: { code: "GHS", exponent: 2, roundingStep: 100, symbol: "GH₵", symbolPosition: "before" },
  MAD: { code: "MAD", exponent: 2, roundingStep: 100, symbol: "DH", symbolPosition: "after" },
  KES: { code: "KES", exponent: 2, roundingStep: 10000, symbol: "KSh", symbolPosition: "before" },
  ZAR: { code: "ZAR", exponent: 2, roundingStep: 100, symbol: "R", symbolPosition: "before" },
  // Europe et Amérique — phases suivantes
  EUR: { code: "EUR", exponent: 2, roundingStep: 10, symbol: "€", symbolPosition: "after" },
  USD: { code: "USD", exponent: 2, roundingStep: 10, symbol: "$", symbolPosition: "before" },
  // Devises d'achat fournisseurs
  CNY: { code: "CNY", exponent: 2, roundingStep: 1, symbol: "¥", symbolPosition: "before" },
  PLN: { code: "PLN", exponent: 2, roundingStep: 10, symbol: "zł", symbolPosition: "after" },
};

export function currency(code: string): CurrencyConfig {
  const config = CURRENCIES[code.toUpperCase()];
  if (!config) throw new Error(`Devise inconnue : ${code}`);
  return config;
}

export function isSupportedCurrency(code: string): boolean {
  return Boolean(CURRENCIES[code.toUpperCase()]);
}

/** Arrondi au pas supérieur : on ne descend jamais sous le prix de revient. */
export function roundUpToStep(minor: number, step: number): number {
  if (step <= 1) return Math.ceil(minor);
  return Math.ceil(minor / step) * step;
}

/**
 * Convertit un montant d'une devise vers une autre.
 * `rate` est le prix d'une unité majeure de `from` exprimé en unités majeures
 * de `to` (1 USD = 8600 GNF → rate = 8600).
 */
export function convert(
  minor: number,
  from: string,
  to: string,
  rate: number,
): number {
  if (from.toUpperCase() === to.toUpperCase()) return minor;
  if (!(rate > 0)) throw new Error(`Taux de change invalide : ${rate}`);
  const src = currency(from);
  const dst = currency(to);
  const major = minor / 10 ** src.exponent;
  return Math.round(major * rate * 10 ** dst.exponent);
}

/** Applique un taux en points de base : 2500 bps = +25 %. */
export function applyBps(minor: number, bps: number): number {
  return Math.round((minor * (10_000 + bps)) / 10_000);
}

/** Part correspondant à un taux en points de base, sans le capital. */
export function bpsOf(minor: number, bps: number): number {
  return Math.round((minor * bps) / 10_000);
}

const GROUP_SEPARATOR = "\u202f"; // espace fine insécable

/** Formate un montant pour l'affichage, sans dépendre de l'Intl du serveur. */
export function formatMoney(minor: number, code: string): string {
  const config = currency(code);
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const unit = 10 ** config.exponent;
  const whole = Math.floor(abs / unit);
  const fraction = abs % unit;

  let text = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR);
  if (config.exponent > 0) {
    text += "," + String(fraction).padStart(config.exponent, "0");
  }
  const withSymbol =
    config.symbolPosition === "before"
      ? `${config.symbol}${GROUP_SEPARATOR}${text}`
      : `${text}${GROUP_SEPARATOR}${config.symbol}`;
  return negative ? `-${withSymbol}` : withSymbol;
}
