import { describe, expect, it } from "vitest";
import { priceOffer, type PricingContext, type PriceableOffer } from "../catalog";

const ctx: PricingContext = {
  country: "GN",
  currency: "GNF",
  dutyByCategory: new Map([
    [null, { rateBps: 2000, fixedMinor: 0 }],
    ["cat-batteries", { rateBps: 2750, fixedMinor: 0 }],
  ]),
  marginRules: [
    { scope: "GLOBAL", categoryId: null, supplierId: null, offerId: null, marginBps: 3000 },
    {
      scope: "SUPPLIER",
      categoryId: null,
      supplierId: "local",
      offerId: null,
      marginBps: 1800,
    },
  ],
  fx: new Map([["USD->GNF", { rate: 8600, bufferBps: 400 }]]),
};

const offreLocale: PriceableOffer = {
  id: "o1",
  costMinor: 680_000,
  currency: "GNF",
  shippingMinor: 35_000,
  categoryId: "cat-batteries",
  supplierId: "local",
  supplierCurrency: "GNF",
  supplierDefaultMarginBps: 1800,
  zoneShippingMinor: 35_000,
  supplierOriginCountry: "GN",
};

describe("douane selon l'origine", () => {
  it("n'applique aucune douane à un vendeur qui livre son propre pays", () => {
    const price = priceOffer(ctx, offreLocale)!;
    expect(price.dutyMinor).toBe(0);
    // 680 000 + 35 000 = 715 000, +18 % = 843 700 → arrondi au millier
    expect(price.saleMinor).toBe(844_000);
  });

  it("applique la douane de la catégorie à une pièce importée", () => {
    const importee: PriceableOffer = {
      ...offreLocale,
      id: "o2",
      supplierId: "cj",
      supplierOriginCountry: "CN",
      currency: "USD",
      costMinor: 7900,
      shippingMinor: 980,
      zoneShippingMinor: 980,
      supplierCurrency: "USD",
      supplierDefaultMarginBps: 3500,
    };
    const price = priceOffer(ctx, importee)!;
    expect(price.dutyMinor).toBeGreaterThan(0);
    // Taux batteries (27,5 %) et non le taux général (20 %).
    const landed = price.costMinor + price.shippingMinor;
    expect(price.dutyMinor).toBe(Math.round((landed * 2750) / 10_000));
  });

  it("retient la marge du fournisseur plutôt que la marge globale", () => {
    const price = priceOffer(ctx, offreLocale)!;
    const base = price.costMinor + price.shippingMinor + price.dutyMinor;
    expect(price.marginMinor).toBe(Math.round((base * 1800) / 10_000));
  });

  it("masque l'offre au lieu d'inventer un prix sans taux de change", () => {
    const sansTaux = priceOffer(
      { ...ctx, fx: new Map() },
      { ...offreLocale, currency: "USD", supplierCurrency: "USD" },
    );
    expect(sansTaux).toBeNull();
  });
});
