import { describe, expect, it } from "vitest";
import { applyBps, bpsOf, convert, formatMoney, roundUpToStep } from "../money";

describe("devises sans décimales", () => {
  it("formate un prix en francs guinéens", () => {
    expect(formatMoney(239000, "GNF")).toBe("239\u202f000\u202fGNF");
  });

  it("formate un prix en euros avec ses centimes", () => {
    expect(formatMoney(4250, "EUR")).toBe("42,50\u202f€");
  });

  it("refuse une devise inconnue plutôt que d'afficher un prix faux", () => {
    expect(() => formatMoney(1000, "ZZZ")).toThrow(/Devise inconnue/);
  });
});

describe("conversion", () => {
  it("convertit du dollar vers le franc guinéen en tenant compte des décimales", () => {
    // 27,00 USD à 8 600 GNF le dollar = 232 200 GNF
    expect(convert(2700, "USD", "GNF", 8600)).toBe(232_200);
  });

  it("ne touche pas un montant déjà dans la bonne devise", () => {
    expect(convert(239000, "GNF", "GNF", 1)).toBe(239000);
  });

  it("refuse un taux nul, qui rendrait toutes les pièces gratuites", () => {
    expect(() => convert(2700, "USD", "GNF", 0)).toThrow(/Taux de change invalide/);
  });
});

describe("arrondi commercial", () => {
  it("arrondit au pas supérieur", () => {
    expect(roundUpToStep(238_417, 1000)).toBe(239_000);
  });

  it("laisse un montant déjà au pas", () => {
    expect(roundUpToStep(239_000, 1000)).toBe(239_000);
  });

  it("n'arrondit jamais vers le bas, pour ne pas vendre à perte", () => {
    expect(roundUpToStep(239_001, 1000)).toBeGreaterThan(239_001);
  });
});

describe("points de base", () => {
  it("ajoute une marge de 35 %", () => {
    expect(applyBps(100_000, 3500)).toBe(135_000);
  });

  it("isole la part correspondant à un taux", () => {
    expect(bpsOf(100_000, 1850)).toBe(18_500);
  });
});
