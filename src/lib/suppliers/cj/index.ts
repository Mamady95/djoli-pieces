/**
 * Connecteur CJdropshipping.
 *
 * C'est le fournisseur de départ du portail : le compte est actif et le
 * catalogue sert à valider le flux de bout en bout avant l'ouverture des
 * comptes revendeur chez les distributeurs spécialisés (Turn 14, Inter Cars).
 */

import type { CatalogSink } from "../sink";
import {
  SupplierError,
  type CancelResult,
  type CatalogItem,
  type ConnectorCapabilities,
  type PlaceOrderInput,
  type PlacedOrder,
  type Quote,
  type RemoteOrderStatus,
  type SupplierConnector,
  type SyncReport,
} from "../types";
import { CJ_ENDPOINTS, type CjClient } from "./client";

type CjProduct = {
  pid: string;
  productSku: string;
  productNameEn?: string;
  productName?: string;
  productImage?: string;
  productImageSet?: string[];
  sellPrice?: string;
  categoryName?: string;
  productWeight?: string;
  variants?: CjVariant[];
};

type CjVariant = {
  vid: string;
  variantSku: string;
  variantNameEn?: string;
  variantSellPrice?: string;
  variantStandard?: string;
  variantWeight?: string;
  variantImage?: string;
};

type CjFreight = {
  logisticName: string;
  logisticPrice: string | number;
  logisticAging?: string;
};

/** CJ exprime ses prix en dollars, en chaîne de caractères. */
function usdToMinor(value: string | number | undefined): number {
  const amount = typeof value === "string" ? Number.parseFloat(value) : value ?? 0;
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

/** « 7-15 jours » → { min: 7, max: 15 } */
function parseAging(aging: string | undefined): { min: number; max: number } {
  const matches = (aging ?? "").match(/\d+/g);
  if (!matches || matches.length === 0) return { min: 7, max: 20 };
  const min = Number.parseInt(matches[0], 10);
  const max = matches[1] ? Number.parseInt(matches[1], 10) : min;
  return { min, max };
}

export class CjConnector implements SupplierConnector {
  readonly capabilities: ConnectorCapabilities = {
    catalog: true,
    stock: true,
    liveQuote: true,
    orderApi: true,
    webhooks: true,
  };

  constructor(
    readonly supplierId: string,
    private readonly client: CjClient,
    private readonly sink: CatalogSink,
    private readonly options: { zones: string[]; pageSize?: number } = { zones: [] },
  ) {}

  async shippingZones(): Promise<string[]> {
    // CJ expédie depuis plusieurs entrepôts vers la plupart des pays. Les zones
    // réellement ouvertes sont celles configurées côté Djoli (SupplierZone) :
    // ouvrir un pays sans avoir vérifié le port et le délai n'a pas de sens.
    return this.options.zones;
  }

  async syncCatalog(options: { limit?: number } = {}): Promise<SyncReport> {
    const pageSize = Math.min(this.options.pageSize ?? 100, 100);
    const report: SyncReport = {
      itemsSeen: 0,
      itemsChanged: 0,
      requestsUsed: 0,
      errors: [],
      partial: false,
    };

    let page = 1;
    const seen: string[] = [];

    while (true) {
      let batch: { list?: CjProduct[]; total?: number };
      try {
        batch = await this.client.get<{ list?: CjProduct[]; total?: number }>(
          CJ_ENDPOINTS.productList,
          { pageNum: page, pageSize },
        );
      } catch (error) {
        report.errors.push(error instanceof Error ? error.message : String(error));
        report.partial = true;
        break;
      }

      const products = batch.list ?? [];
      if (products.length === 0) break;

      const items = products.flatMap((product) => this.toCatalogItems(product));
      report.itemsSeen += items.length;
      seen.push(...items.map((item) => item.sku));
      report.itemsChanged += await this.sink.upsertItems(this.supplierId, items);

      if (options.limit && report.itemsSeen >= options.limit) {
        report.partial = true;
        break;
      }
      if (products.length < pageSize) break;
      page += 1;
    }

    if (!report.partial && this.sink.deactivateMissing) {
      await this.sink.deactivateMissing(this.supplierId, seen);
    }
    report.requestsUsed = this.client.requestsUsed;
    return report;
  }

  private toCatalogItems(product: CjProduct): CatalogItem[] {
    const name = product.productNameEn ?? product.productName ?? product.productSku;
    const images = product.productImageSet?.length
      ? product.productImageSet
      : product.productImage
        ? [product.productImage]
        : [];
    const categoryPath = product.categoryName
      ? product.categoryName.split(/\s*>\s*/)
      : undefined;

    // Un produit CJ sans variante reste vendable : on crée une offre unique.
    if (!product.variants || product.variants.length === 0) {
      return [
        {
          sku: product.productSku,
          name,
          categoryPath,
          cost: { minor: usdToMinor(product.sellPrice), currency: "USD" },
          // La quantité ne vient pas de la liste : elle est rafraîchie par
          // syncStock, qui interroge l'inventaire variante par variante.
          stock: 0,
          weightGrams: product.productWeight ? Math.round(Number(product.productWeight)) : undefined,
          images,
        },
      ];
    }

    return product.variants.map((variant) => ({
      sku: variant.variantSku,
      name,
      variantLabel: variant.variantNameEn ?? variant.variantStandard,
      categoryPath,
      cost: {
        minor: usdToMinor(variant.variantSellPrice ?? product.sellPrice),
        currency: "USD",
      },
      stock: 0,
      weightGrams: variant.variantWeight ? Math.round(Number(variant.variantWeight)) : undefined,
      images: variant.variantImage ? [variant.variantImage, ...images] : images,
    }));
  }

  async syncStock(skus?: string[]): Promise<SyncReport> {
    const report: SyncReport = {
      itemsSeen: 0,
      itemsChanged: 0,
      requestsUsed: 0,
      errors: [],
      partial: false,
    };
    if (!skus || skus.length === 0) return report;

    for (const sku of skus) {
      try {
        const data = await this.client.get<Array<{ areaEn?: string; storageNum?: number }>>(
          CJ_ENDPOINTS.variantStock,
          { vid: sku },
        );
        const total = (data ?? []).reduce((sum, row) => sum + (row.storageNum ?? 0), 0);
        report.itemsSeen += 1;
        report.itemsChanged += await this.sink.updateStock(this.supplierId, [
          { sku, stock: total },
        ]);
      } catch (error) {
        report.errors.push(`${sku} : ${error instanceof Error ? error.message : error}`);
        report.partial = true;
      }
    }
    report.requestsUsed = this.client.requestsUsed;
    return report;
  }

  async getQuote(sku: string, quantity: number, destinationCountry: string): Promise<Quote> {
    const [stockRows, freightRows] = await Promise.all([
      this.client.get<Array<{ storageNum?: number }>>(CJ_ENDPOINTS.variantStock, { vid: sku }),
      this.client.post<CjFreight[]>(CJ_ENDPOINTS.freight, {
        startCountryCode: "CN",
        endCountryCode: destinationCountry,
        products: [{ quantity, vid: sku }],
      }),
    ]);

    const stock = (stockRows ?? []).reduce((sum, row) => sum + (row.storageNum ?? 0), 0);
    // CJ renvoie plusieurs transporteurs : on retient le moins cher, le délai
    // étant affiché à l'acheteur avec sa fourchette.
    const cheapest = (freightRows ?? [])
      .slice()
      .sort((a, b) => usdToMinor(a.logisticPrice) - usdToMinor(b.logisticPrice))[0];

    if (!cheapest) {
      throw new SupplierError(
        this.supplierId,
        `CJ ne propose aucune expédition vers ${destinationCountry} pour ${sku}`,
      );
    }

    const aging = parseAging(cheapest.logisticAging);
    return {
      sku,
      quantity,
      available: stock >= quantity,
      stock,
      cost: { minor: 0, currency: "USD" }, // renseigné par l'appelant depuis l'offre
      shipping: { minor: usdToMinor(cheapest.logisticPrice), currency: "USD" },
      leadTimeMinDays: aging.min,
      leadTimeMaxDays: aging.max,
      shippingMethod: cheapest.logisticName,
    };
  }

  async placeOrder(input: PlaceOrderInput): Promise<PlacedOrder> {
    const data = await this.client.post<{ orderId: string; orderAmount?: number | string }>(
      CJ_ENDPOINTS.createOrder,
      {
        orderNumber: input.reference,
        shippingCountryCode: input.destination.country,
        shippingProvince: input.destination.city,
        shippingCity: input.destination.city,
        shippingAddress: input.destination.line1,
        shippingAddress2: input.destination.line2,
        shippingCustomerName: input.destination.fullName,
        shippingZip: input.destination.postalCode,
        shippingPhone: input.destination.phone,
        remark: input.note,
        logisticName: input.shippingMethod,
        fromCountryCode: "CN",
        products: input.lines.map((line) => ({ vid: line.sku, quantity: line.quantity })),
      },
    );

    return {
      externalRef: data.orderId,
      cost: { minor: usdToMinor(data.orderAmount), currency: "USD" },
      shippingMethod: input.shippingMethod,
      // CJ crée la commande impayée : elle doit être réglée depuis le solde du
      // compte, sans quoi elle ne part jamais en préparation.
      requiresPayment: true,
    };
  }

  async getOrderStatus(externalRef: string): Promise<RemoteOrderStatus> {
    const data = await this.client.get<{
      orderStatus?: string;
      trackNumber?: string;
      logisticName?: string;
    }>(CJ_ENDPOINTS.orderDetail, { orderId: externalRef });

    return {
      externalRef,
      status: mapCjStatus(data.orderStatus),
      carrier: data.logisticName,
      trackingNumber: data.trackNumber,
    };
  }

  async cancelOrder(externalRef: string): Promise<CancelResult> {
    try {
      await this.client.post(CJ_ENDPOINTS.cancelOrder, { orderId: externalRef });
      return { cancelled: true };
    } catch (error) {
      return {
        cancelled: false,
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

/** Normalise les statuts CJ vers ceux du portail. */
export function mapCjStatus(status: string | undefined): RemoteOrderStatus["status"] {
  switch ((status ?? "").toUpperCase()) {
    case "CREATED":
    case "UNPAID":
      return "SENT";
    case "IN_CART":
      return "PENDING";
    case "PAID":
    case "PROCESSING":
      return "CONFIRMED";
    case "SHIPPED":
    case "FULFILLED":
      return "SHIPPED";
    case "DELIVERED":
      return "DELIVERED";
    case "CANCELLED":
    case "CANCELED":
      return "CANCELLED";
    default:
      return "SENT";
  }
}
