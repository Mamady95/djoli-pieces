import { describe, expect, it } from "vitest";
import { computePrice, resolveMarginBps } from "../pricing";

describe("hiérarchie des marges", () => {
  it("retient la règle la plus spécifique", () => {
    const bps = resolveMarginBps(
      [
        { scope: "GLOBAL", marginBps: 3000 },
        { scope: "CATEGORY", marginBps: 3500 },
        { scope: "OFFER", marginBps: 1200 },
      ],
      2500,
    );
    expect(bps).toBe(1200);
  });

  it("retombe sur la marge par défaut du fournisseur sans aucune règle", () => {
    expect(resolveMarginBps([], 3500)).toBe(3500);
  });
});

describe("prix affiché, port et douane inclus", () => {
  // Cas de référence : une pièce achetée 12,00 USD chez CJ, 6,50 USD de port
  // vers la Guinée, 20 % de douane, 35 % de marge, dollar à 8 600 GNF.
  const input = {
    costMinor: 1200,
    costCurrency: "USD",
    shippingMinor: 650,
    dutyRateBps: 2000,
    marginBps: 3500,
    targetCurrency: "GNF",
    fx: { rate: 8600, bufferBps: 300 },
  };

  it("inclut le port et la douane dans le prix, sans frais à la livraison", () => {
    const price = computePrice(input);
    // Rien ne reste à payer en plus : le prix couvre achat + port + douane.
    expect(price.saleMinor).toBeGreaterThan(
      price.costMinor + price.shippingMinor + price.dutyMinor,
    );
    expect(price.currency).toBe("GNF");
  });

  it("applique le coussin de change au taux et pas au prix", () => {
    const price = computePrice(input);
    expect(price.effectiveRate).toBeCloseTo(8600 * 1.03, 6);
  });

  it("arrondit au millier supérieur en francs guinéens", () => {
    const price = computePrice(input);
    expect(price.saleMinor % 1000).toBe(0);
    expect(price.roundingMinor).toBeGreaterThanOrEqual(0);
  });

  it("détaille la décomposition pour la transparence", () => {
    const price = computePrice(input);
    const recomposed =
      price.costMinor +
      price.shippingMinor +
      price.dutyMinor +
      price.marginMinor +
      price.roundingMinor;
    expect(recomposed).toBe(price.saleMinor);
  });

  it("calcule la douane sur l'achat ET le port, pas sur l'achat seul", () => {
    const withShipping = computePrice(input);
    const withoutShipping = computePrice({ ...input, shippingMinor: 0 });
    expect(withShipping.dutyMinor).toBeGreaterThan(withoutShipping.dutyMinor);
  });

  it("refuse de calculer un prix sans taux de change plutôt que d'en inventer un", () => {
    expect(() => computePrice({ ...input, fx: null })).toThrow(/Taux de change manquant/);
  });

  it("se passe de taux quand fournisseur et affichage partagent la devise", () => {
    const price = computePrice({
      costMinor: 150_000,
      costCurrency: "GNF",
      shippingMinor: 20_000,
      dutyRateBps: 0,
      marginBps: 3000,
      targetCurrency: "GNF",
      fx: null,
    });
    expect(price.effectiveRate).toBe(1);
    expect(price.saleMinor).toBe(221_000);
  });

  it("ajoute les frais fixes de dédouanement dans la devise d'affichage", () => {
    const base = computePrice(input);
    const withFixed = computePrice({ ...input, dutyFixedMinor: 50_000 });
    expect(withFixed.saleMinor).toBeGreaterThan(base.saleMinor);
  });
});
