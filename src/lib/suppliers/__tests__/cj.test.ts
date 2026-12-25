import { describe, expect, it } from "vitest";
import { CjClient, CJ_ENDPOINTS } from "../cj/client";
import { CjConnector, mapCjStatus } from "../cj";
import { InMemoryCatalogSink } from "../sink";
import { SupplierQuotaError } from "../types";

/** Faux CJ : renvoie ce qu'on lui dit, et compte les appels reçus. */
function fakeCj(routes: Record<string, unknown>, options: { status?: number } = {}) {
  const calls: string[] = [];
  const fetchImpl = (async (url: string | URL) => {
    const path = new URL(String(url)).pathname.replace("/api2.0/v1", "");
    calls.push(path);
    if (options.status && path !== CJ_ENDPOINTS.accessToken) {
      return new Response("{}", { status: options.status });
    }
    const data = routes[path];
    return new Response(
      JSON.stringify({ code: 200, result: true, message: "ok", data: data ?? null }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

function client(fetchImpl: typeof fetch) {
  let stored: { accessToken: string; expiresAt: Date } | null = null;
  return new CjClient({
    supplierId: "cj",
    email: "test@djoli.test",
    apiKey: "cle-de-test",
    fetchImpl,
    tokenStore: {
      async read() {
        return stored;
      },
      async write(token) {
        stored = { accessToken: token.accessToken, expiresAt: token.expiresAt };
      },
    },
  });
}

const TOKEN = {
  accessToken: "jeton",
  accessTokenExpiryDate: new Date(Date.now() + 180 * 86_400_000).toISOString(),
};

describe("synchronisation du catalogue CJ", () => {
  it("transforme chaque variante en une offre distincte", async () => {
    const { fetchImpl } = fakeCj({
      [CJ_ENDPOINTS.accessToken]: TOKEN,
      [CJ_ENDPOINTS.productList]: {
        total: 1,
        list: [
          {
            pid: "p1",
            productSku: "CJNSFJST00440",
            productNameEn: "Plaquettes de frein avant",
            categoryName: "Auto > Freinage",
            sellPrice: "12.00",
            productImage: "https://cj.example/image.jpg",
            variants: [
              { vid: "v1", variantSku: "CJNSFJST00440-AV", variantSellPrice: "12.00" },
              { vid: "v2", variantSku: "CJNSFJST00440-AR", variantSellPrice: "13.50" },
            ],
          },
        ],
      },
    });

    const sink = new InMemoryCatalogSink();
    const connector = new CjConnector("cj", client(fetchImpl), sink, { zones: ["GN"] });
    const report = await connector.syncCatalog();

    expect(report.itemsSeen).toBe(2);
    expect(report.partial).toBe(false);
    expect([...sink.items.keys()]).toEqual(["CJNSFJST00440-AV", "CJNSFJST00440-AR"]);
    // Les prix CJ sont en dollars : 13,50 USD = 1350 en unite mineure.
    expect(sink.items.get("CJNSFJST00440-AR")?.cost).toEqual({ minor: 1350, currency: "USD" });
    expect(sink.items.get("CJNSFJST00440-AV")?.categoryPath).toEqual(["Auto", "Freinage"]);
  });

  it("marque la synchro comme partielle au lieu de pretendre qu'elle a reussi", async () => {
    const { fetchImpl } = fakeCj({ [CJ_ENDPOINTS.accessToken]: TOKEN }, { status: 500 });
    const connector = new CjConnector("cj", client(fetchImpl), new InMemoryCatalogSink(), {
      zones: ["GN"],
    });
    const report = await connector.syncCatalog();

    expect(report.partial).toBe(true);
    expect(report.errors).toHaveLength(1);
  });
});

describe("verification en temps reel", () => {
  it("additionne le stock des entrepots et retient l'expedition la moins chere", async () => {
    const { fetchImpl } = fakeCj({
      [CJ_ENDPOINTS.accessToken]: TOKEN,
      [CJ_ENDPOINTS.variantStock]: [{ storageNum: 12 }, { storageNum: 30 }],
      [CJ_ENDPOINTS.freight]: [
        { logisticName: "CJPacket Ordinary", logisticPrice: "9.80", logisticAging: "12-20" },
        { logisticName: "DHL", logisticPrice: "32.00", logisticAging: "5-8" },
      ],
    });

    const connector = new CjConnector("cj", client(fetchImpl), new InMemoryCatalogSink(), {
      zones: ["GN"],
    });
    const quote = await connector.getQuote("v1", 2, "GN");

    expect(quote.stock).toBe(42);
    expect(quote.available).toBe(true);
    expect(quote.shipping).toEqual({ minor: 980, currency: "USD" });
    expect(quote.shippingMethod).toBe("CJPacket Ordinary");
    expect(quote).toMatchObject({ leadTimeMinDays: 12, leadTimeMaxDays: 20 });
  });

  it("declare la piece indisponible quand le stock ne couvre pas la quantite", async () => {
    const { fetchImpl } = fakeCj({
      [CJ_ENDPOINTS.accessToken]: TOKEN,
      [CJ_ENDPOINTS.variantStock]: [{ storageNum: 1 }],
      [CJ_ENDPOINTS.freight]: [{ logisticName: "CJPacket", logisticPrice: "9.80" }],
    });
    const connector = new CjConnector("cj", client(fetchImpl), new InMemoryCatalogSink(), {
      zones: ["GN"],
    });

    const quote = await connector.getQuote("v1", 3, "GN");
    expect(quote.available).toBe(false);
  });

  it("refuse la piece quand CJ ne dessert pas la destination", async () => {
    const { fetchImpl } = fakeCj({
      [CJ_ENDPOINTS.accessToken]: TOKEN,
      [CJ_ENDPOINTS.variantStock]: [{ storageNum: 10 }],
      [CJ_ENDPOINTS.freight]: [],
    });
    const connector = new CjConnector("cj", client(fetchImpl), new InMemoryCatalogSink(), {
      zones: ["GN"],
    });

    await expect(connector.getQuote("v1", 1, "GN")).rejects.toThrow(/aucune exp\u00e9dition/i);
  });
});

describe("commande", () => {
  it("transmet la commande et signale qu'elle reste a regler", async () => {
    const { fetchImpl, calls } = fakeCj({
      [CJ_ENDPOINTS.accessToken]: TOKEN,
      [CJ_ENDPOINTS.createOrder]: { orderId: "CJ-98765", orderAmount: "21.80" },
    });
    const connector = new CjConnector("cj", client(fetchImpl), new InMemoryCatalogSink(), {
      zones: ["GN"],
    });

    const placed = await connector.placeOrder({
      reference: "DJP-000123",
      destination: {
        country: "GN",
        city: "Conakry",
        line1: "Kaloum, immeuble 4",
        fullName: "Mamady Kante",
        phone: "+224600000000",
      },
      lines: [{ sku: "v1", quantity: 2 }],
    });

    expect(placed.externalRef).toBe("CJ-98765");
    expect(placed.cost).toEqual({ minor: 2180, currency: "USD" });
    // CJ cree la commande impayee : sans reglement elle ne part jamais.
    expect(placed.requiresPayment).toBe(true);
    expect(calls).toContain(CJ_ENDPOINTS.createOrder);
  });

  it("traduit les statuts CJ vers ceux du portail", () => {
    expect(mapCjStatus("UNPAID")).toBe("SENT");
    expect(mapCjStatus("PROCESSING")).toBe("CONFIRMED");
    expect(mapCjStatus("SHIPPED")).toBe("SHIPPED");
    expect(mapCjStatus("CANCELLED")).toBe("CANCELLED");
    expect(mapCjStatus(undefined)).toBe("SENT");
  });
});

describe("quotas", () => {
  it("distingue un depassement de quota d'une panne, pour ne pas insister", async () => {
    const { fetchImpl } = fakeCj({ [CJ_ENDPOINTS.accessToken]: TOKEN }, { status: 429 });
    const connector = new CjConnector("cj", client(fetchImpl), new InMemoryCatalogSink(), {
      zones: ["GN"],
    });

    await expect(connector.getQuote("v1", 1, "GN")).rejects.toBeInstanceOf(SupplierQuotaError);
  });
});
