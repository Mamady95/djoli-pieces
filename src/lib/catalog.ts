/**
 * Lecture du catalogue pour une destination donnée.
 *
 * Deux responsabilités :
 *  1. ne montrer que les offres livrables vers le pays du visiteur,
 *  2. calculer le prix affiché à partir du prix d'achat, du port, de la
 *     douane, du change et de la marge — jamais un prix stocké.
 */

import { SupplierStatus } from "@prisma/client";
import { prisma } from "./db";
import { computePrice, resolveMarginBps, type MarginScope } from "./pricing";
import type { PriceBreakdown } from "./pricing";

/** Au-delà de ce délai, une quantité n'est plus annoncée comme certaine. */
export const STOCK_STALE_HOURS = 6;

export type PricingContext = {
  country: string;
  currency: string;
  dutyByCategory: Map<string | null, { rateBps: number; fixedMinor: number }>;
  marginRules: Array<{
    scope: MarginScope;
    categoryId: string | null;
    supplierId: string | null;
    offerId: string | null;
    marginBps: number;
  }>;
  fx: Map<string, { rate: number; bufferBps: number }>;
};

export async function loadPricingContext(
  country: string,
  currency: string,
): Promise<PricingContext> {
  const [dutyRules, marginRules, fxRates] = await Promise.all([
    prisma.dutyRule.findMany({ where: { country } }),
    prisma.marginRule.findMany({ where: { active: true } }),
    prisma.fxRate.findMany(),
  ]);

  return {
    country,
    currency,
    dutyByCategory: new Map(
      dutyRules.map((rule) => [
        rule.categoryId,
        { rateBps: rule.rateBps, fixedMinor: rule.fixedMinor },
      ]),
    ),
    marginRules: marginRules.map((rule) => ({
      scope: rule.scope as MarginScope,
      categoryId: rule.categoryId,
      supplierId: rule.supplierId,
      offerId: rule.offerId,
      marginBps: rule.marginBps,
    })),
    fx: new Map(
      fxRates.map((rate) => [
        `${rate.base}->${rate.quote}`,
        { rate: Number(rate.rate), bufferBps: rate.bufferBps },
      ]),
    ),
  };
}

export type PriceableOffer = {
  id: string;
  costMinor: number;
  currency: string;
  shippingMinor: number | null;
  categoryId: string | null;
  supplierId: string;
  supplierCurrency: string;
  supplierDefaultMarginBps: number;
  zoneShippingMinor: number;
  /** Pays d'expédition du fournisseur. */
  supplierOriginCountry: string;
};

/**
 * Prix affiché d'une offre. Renvoie null quand il manque un taux de change :
 * mieux vaut masquer une offre que d'afficher un prix inventé.
 */
export function priceOffer(
  ctx: PricingContext,
  offer: PriceableOffer,
): PriceBreakdown | null {
  // Pas d'importation, pas de douane : un vendeur local qui livre son propre
  // pays n'a aucun droit à répercuter, et lui en facturer rendrait ses prix
  // absurdes face à la concurrence du marché.
  const imported = offer.supplierOriginCountry.toUpperCase() !== ctx.country.toUpperCase();
  const duty = imported
    ? (ctx.dutyByCategory.get(offer.categoryId) ??
       ctx.dutyByCategory.get(null) ?? { rateBps: 0, fixedMinor: 0 })
    : { rateBps: 0, fixedMinor: 0 };

  const applicable = ctx.marginRules.filter((rule) => {
    switch (rule.scope) {
      case "OFFER":
        return rule.offerId === offer.id;
      case "SUPPLIER":
        return rule.supplierId === offer.supplierId;
      case "CATEGORY":
        return rule.categoryId !== null && rule.categoryId === offer.categoryId;
      case "GLOBAL":
        return true;
    }
  });

  const marginBps = resolveMarginBps(applicable, offer.supplierDefaultMarginBps);

  const sameCurrency = offer.currency.toUpperCase() === ctx.currency.toUpperCase();
  const fx = sameCurrency
    ? null
    : ctx.fx.get(`${offer.currency.toUpperCase()}->${ctx.currency.toUpperCase()}`);
  if (!sameCurrency && !fx) return null;

  return computePrice({
    costMinor: offer.costMinor,
    costCurrency: offer.currency,
    shippingMinor: offer.shippingMinor ?? offer.zoneShippingMinor,
    dutyRateBps: duty.rateBps,
    dutyFixedMinor: duty.fixedMinor,
    marginBps,
    targetCurrency: ctx.currency,
    fx: fx ?? null,
  });
}

export type OfferView = {
  offerId: string;
  supplierId: string;
  supplierName: string;
  supplierType: string;
  sku: string;
  variantLabel: string | null;
  price: PriceBreakdown;
  stock: number;
  stockCapped: boolean;
  stockFresh: boolean;
  leadTimeMinDays: number;
  leadTimeMaxDays: number;
};

export type PartView = {
  id: string;
  slug: string;
  reference: string;
  name: string;
  description: string | null;
  brand: string | null;
  categoryName: string | null;
  imageUrl: string | null;
  equivalentReferences: string[];
  fitments: string[];
  offers: OfferView[];
  /** Meilleure offre : la moins chère parmi celles réellement disponibles. */
  bestOffer: OfferView | null;
};

const offerInclude = {
  supplier: { include: { zones: true } },
  product: { include: { brand: true, category: true } },
} as const;

function toOfferView(
  ctx: PricingContext,
  offer: {
    id: string;
    sku: string;
    variantLabel: string | null;
    costMinor: number;
    currency: string;
    stock: number;
    stockCapped: boolean;
    stockSyncedAt: Date | null;
    leadTimeDays: number | null;
    shippingMinor: number | null;
    supplier: {
      id: string;
      name: string;
      type: string;
      originCountry: string;
      currency: string;
      defaultMarginBps: number;
      processingDays: number;
      stockDisplayCap: number | null;
      zones: Array<{
        country: string;
        shippingMinor: number;
        leadTimeMinDays: number;
        leadTimeMaxDays: number;
        active: boolean;
      }>;
    };
    product: { categoryId: string | null };
  },
): OfferView | null {
  const zone = offer.supplier.zones.find(
    (candidate) => candidate.country === ctx.country && candidate.active,
  );
  if (!zone) return null;

  const price = priceOffer(ctx, {
    id: offer.id,
    costMinor: offer.costMinor,
    currency: offer.currency,
    shippingMinor: offer.shippingMinor,
    categoryId: offer.product.categoryId,
    supplierId: offer.supplier.id,
    supplierCurrency: offer.supplier.currency,
    supplierDefaultMarginBps: offer.supplier.defaultMarginBps,
    zoneShippingMinor: zone.shippingMinor,
    supplierOriginCountry: offer.supplier.originCountry,
  });
  if (!price) return null;

  const freshnessLimit = Date.now() - STOCK_STALE_HOURS * 3_600_000;
  const cap = offer.supplier.stockDisplayCap;

  return {
    offerId: offer.id,
    supplierId: offer.supplier.id,
    supplierName: offer.supplier.name,
    supplierType: offer.supplier.type,
    sku: offer.sku,
    variantLabel: offer.variantLabel,
    price,
    stock: offer.stock,
    // Plafond fournisseur : on affichera « 10+ », jamais un chiffre faux.
    stockCapped: offer.stockCapped || (cap !== null && offer.stock >= cap),
    stockFresh: offer.stockSyncedAt ? offer.stockSyncedAt.getTime() > freshnessLimit : false,
    leadTimeMinDays: (offer.leadTimeDays ?? zone.leadTimeMinDays) + offer.supplier.processingDays,
    leadTimeMaxDays: (offer.leadTimeDays ?? zone.leadTimeMaxDays) + offer.supplier.processingDays,
  };
}

function toPartView(
  ctx: PricingContext,
  product: {
    id: string;
    slug: string;
    reference: string;
    name: string;
    description: string | null;
    brand: { name: string } | null;
    category: { name: string } | null;
    categoryId: string | null;
    images: Array<{ url: string }>;
    references: Array<{ reference: string }>;
    fitments: Array<{
      engine: { name: string; model: { name: string; make: { name: string } } };
    }>;
    offers: Parameters<typeof toOfferView>[1][];
  },
): PartView {
  const offers = product.offers
    .map((offer) => toOfferView(ctx, offer))
    .filter((offer): offer is OfferView => offer !== null)
    .sort((a, b) => a.price.saleMinor - b.price.saleMinor);

  const available = offers.filter((offer) => offer.stock > 0);

  return {
    id: product.id,
    slug: product.slug,
    reference: product.reference,
    name: product.name,
    description: product.description,
    brand: product.brand?.name ?? null,
    categoryName: product.category?.name ?? null,
    imageUrl: product.images[0]?.url ?? null,
    equivalentReferences: product.references.map((reference) => reference.reference),
    fitments: product.fitments.map(
      (fitment) =>
        `${fitment.engine.model.make.name} ${fitment.engine.model.name} ${fitment.engine.name}`,
    ),
    offers,
    bestOffer: available[0] ?? null,
  };
}

const productInclude = {
  brand: true,
  category: true,
  images: { orderBy: { position: "asc" } },
  references: true,
  fitments: {
    include: { engine: { include: { model: { include: { make: true } } } } },
  },
  offers: { where: { active: true }, include: offerInclude },
} as const;

export type SearchParams = {
  query?: string;
  categorySlug?: string;
  engineId?: string;
  country: string;
  currency: string;
  page?: number;
  perPage?: number;
};

export async function searchParts(params: SearchParams): Promise<{
  parts: PartView[];
  total: number;
  page: number;
  perPage: number;
}> {
  const page = Math.max(1, params.page ?? 1);
  const perPage = Math.min(60, params.perPage ?? 24);
  const ctx = await loadPricingContext(params.country, params.currency);

  const trimmed = params.query?.trim();
  const where = {
    // Une pièce sans offre livrable vers cette destination n'a rien à faire
    // dans les résultats.
    offers: {
      some: {
        active: true,
        supplier: {
          status: SupplierStatus.ACTIVE,
          zones: { some: { country: params.country, active: true } },
        },
      },
    },
    ...(params.categorySlug
      ? {
          category: {
            OR: [
              { slug: params.categorySlug },
              { parent: { slug: params.categorySlug } },
            ],
          },
        }
      : {}),
    ...(params.engineId ? { fitments: { some: { engineId: params.engineId } } } : {}),
    ...(trimmed
      ? {
          OR: [
            { reference: { contains: trimmed, mode: "insensitive" as const } },
            { name: { contains: trimmed, mode: "insensitive" as const } },
            { description: { contains: trimmed, mode: "insensitive" as const } },
            {
              references: {
                some: { reference: { contains: trimmed, mode: "insensitive" as const } },
              },
            },
            { brand: { name: { contains: trimmed, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: { name: "asc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    parts: products.map((product) => toPartView(ctx, product)),
    total,
    page,
    perPage,
  };
}

export async function getPart(
  slug: string,
  country: string,
  currency: string,
): Promise<PartView | null> {
  const product = await prisma.product.findUnique({
    where: { slug },
    include: productInclude,
  });
  if (!product) return null;
  const ctx = await loadPricingContext(country, currency);
  return toPartView(ctx, product);
}

export async function listCategories() {
  return prisma.category.findMany({
    where: { parentId: null },
    include: { children: { orderBy: { position: "asc" } } },
    orderBy: { position: "asc" },
  });
}

export async function listVehicleMakes() {
  return prisma.vehicleMake.findMany({
    include: {
      models: {
        include: { engines: { orderBy: { name: "asc" } } },
        orderBy: { name: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });
}
