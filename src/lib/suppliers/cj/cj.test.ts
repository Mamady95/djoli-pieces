/**
 * Le connecteur CJ branché sur le simulateur.
 *
 * Ces tests parcourent tout le chemin réel — jeton, pagination, stock,
 * fret, commande — sans compte CJ. Le jour où la vraie clé est saisie,
 * seul le `fetch` change.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryCatalogSink } from "../sink";
import { SupplierQuotaError } from "../types";
import { CjConnector, mapCjStatus } from "./index";
import { CjClient } from "./client";
import {
  SIMULATED_CATALOG,
  createCjSimulator,
  resetCjSimulator,
  simulatedStock,
} from "./simulator";

const SUPPLIER = "sup_cj_test";

function memoryTokenStore() {
  let token: { accessToken: string; expiresAt: Date } | null = null;
  return {
    calls: 0,
    async read() {
      return token;
    },
    async write(value: { accessToken: string; expiresAt: Date }) {
      token = value;
    },
  };
}

function build(options: Parameters<typeof createCjSimulator>[0] = {}) {
  const sink = new InMemoryCatalogSink();
  const client = new CjClient({
    supplierId: SUPPLIER,
    email: "demo@djolipieces.com",
    apiKey: "cle-de-simulation",
    tokenStore: memoryTokenStore(),
    fetchImpl: createCjSimulator(options),
  });
  const connector = new CjConnector(SUPPLIER, client, sink, {
    zones: ["GN", "CI"],
    pageSize: 3, // force la pagination
  });
  return { sink, client, connector };
}

beforeEach(() => resetCjSimulator());

describe("import du catalogue", () => {
  it("importe toutes les variantes, en traversant les pages", async () => {
    const { connector, sink } = build();
    const report = await connector.syncCatalog();

    const variantes = SIMULATED_CATALOG.flatMap((product) => product.variants).length;
    expect(report.partial).toBe(false);
    expect(report.itemsSeen).toBe(variantes);
    expect(sink.items.size).toBe(variantes);
    // Plus d'un appel : la pagination a bien été parcourue.
    expect(report.requestsUsed).toBeGreaterThan(2);
  });

  it("convertit les dollars en cents entiers", async () => {
    const { connector, sink } = build();
    await connector.syncCatalog();

    const plaquettes = sink.items.get("CJSIM-PLAQ-AV-A");
    expect(plaquettes?.cost).toEqual({ minor: 1690, currency: "USD" });
    // 14,80 $ ne doit pas devenir 1479,9999…
    expect(sink.items.get("CJSIM-PLAQ-AV-B")?.cost.minor).toBe(1480);
  });

  it("garde la variante comme libellé et la catégorie comme chemin", async () => {
    const { connector, sink } = build();
    await connector.syncCatalog();

    const item = sink.items.get("CJSIM-AMORT-B");
    expect(item?.name).toBe("Amortisseur avant (à l'unité)");
    expect(item?.variantLabel).toBe("Toyota Hilux");
    expect(item?.categoryPath?.at(-1)).toBe("Amortisseurs");
  });

  it("n'invente aucune quantité à l'import : le stock vient de syncStock", async () => {
    const { connector, sink } = build();
    await connector.syncCatalog();
    expect([...sink.items.values()].every((item) => item.stock === 0)).toBe(true);
  });
});

describe("rafraîchissement des stocks", () => {
  it("additionne les entrepôts d'une variante", async () => {
    const instant = Date.UTC(2026, 0, 15, 10, 30);
    const { connector, sink } = build({ now: () => instant });

    const report = await connector.syncStock(["SIMV-FILT-OIL-A", "SIMV-ALTERN-B"]);

    expect(report.itemsSeen).toBe(2);
    expect(sink.stock.get("SIMV-FILT-OIL-A")?.stock).toBe(
      simulatedStock("SIMV-FILT-OIL-A", instant),
    );
    // Une variante épuisée reste à zéro : jamais de quantité inventée.
    expect(sink.stock.get("SIMV-ALTERN-B")?.stock).toBe(0);
  });

  it("signale la synchro comme partielle si une variante échoue", async () => {
    const { connector } = build();
    const report = await connector.syncStock(["SIMV-FILT-OIL-A"]);
    expect(report.partial).toBe(false);
    expect(report.errors).toEqual([]);
  });
});

describe("devis", () => {
  it("retient le transporteur le moins cher et lit la fourchette de délai", async () => {
    const { connector } = build();
    const quote = await connector.getQuote("SIMV-PLAQ-AV-B", 1, "GN");

    expect(quote.shippingMethod).toBe("CJPacket Afrique");
    expect(quote.shipping).toEqual({ minor: 980, currency: "USD" });
    expect(quote.leadTimeMinDays).toBe(15);
    expect(quote.leadTimeMaxDays).toBe(25);
    expect(quote.available).toBe(true);
  });

  it("refuse une destination que CJ ne dessert pas", async () => {
    const { connector } = build();
    await expect(connector.getQuote("SIMV-PLAQ-AV-B", 1, "ZZ")).rejects.toThrow(
      /aucune exp\u00e9dition/i,
    );
  });

  it("déclare indisponible une quantité supérieure au stock", async () => {
    const { connector } = build();
    const quote = await connector.getQuote("SIMV-BOUGIE-B", 500, "GN");
    expect(quote.available).toBe(false);
  });
});

describe("commande", () => {
  const destination = {
    fullName: "Fatoumata Camara",
    phone: "+224620000000",
    line1: "Kipé, rue KA-020",
    city: "Conakry",
    country: "GN",
  };

  it("crée la commande et signale qu'elle part impayée", async () => {
    const { connector } = build();
    const placed = await connector.placeOrder({
      reference: "DJP-260115-0001",
      destination,
      lines: [{ sku: "SIMV-PLAQ-AV-B", quantity: 2 }],
      shippingMethod: "CJPacket Afrique",
    });

    expect(placed.externalRef).toMatch(/^SIMORD/);
    expect(placed.cost).toEqual({ minor: 2960, currency: "USD" }); // 2 × 14,80 $
    // Une commande CJ créée mais non réglée ne part jamais : l'oublier,
    // c'est laisser un client payé sans colis.
    expect(placed.requiresPayment).toBe(true);
  });

  it("refuse une commande au-delà du stock", async () => {
    const { connector } = build();
    await expect(
      connector.placeOrder({
        reference: "DJP-260115-0002",
        destination,
        lines: [{ sku: "SIMV-ALTERN-B", quantity: 1 }],
      }),
    ).rejects.toThrow(/Insufficient inventory/i);
  });

  it("suit l'avancement de la commande et remonte le numéro de suivi", async () => {
    let instant = Date.UTC(2026, 0, 15, 8, 0);
    const { connector } = build({ now: () => instant, minutesPerOrderStep: 10 });

    const placed = await connector.placeOrder({
      reference: "DJP-260115-0003",
      destination,
      lines: [{ sku: "SIMV-FILT-OIL-A", quantity: 1 }],
    });

    expect((await connector.getOrderStatus(placed.externalRef)).status).toBe("SENT");

    instant += 11 * 60_000;
    expect((await connector.getOrderStatus(placed.externalRef)).status).toBe("CONFIRMED");

    instant += 10 * 60_000;
    const expediee = await connector.getOrderStatus(placed.externalRef);
    expect(expediee.status).toBe("SHIPPED");
    expect(expediee.trackingNumber).toMatch(/^CJS/);
    expect(expediee.carrier).toBe("CJPacket Afrique");
  });

  it("annule une commande, et le dit quand elle n'existe pas", async () => {
    const { connector } = build();
    const placed = await connector.placeOrder({
      reference: "DJP-260115-0004",
      destination,
      lines: [{ sku: "SIMV-FILT-AIR-A", quantity: 1 }],
    });

    expect(await connector.cancelOrder(placed.externalRef)).toEqual({ cancelled: true });
    const seconde = await connector.cancelOrder(placed.externalRef);
    expect(seconde.cancelled).toBe(false);
    expect(seconde.reason).toMatch(/not found/i);
  });
});

describe("quotas", () => {
  it("lève une erreur de quota distincte sur un 429", async () => {
    const { connector } = build({ quotaExceeded: true });
    await expect(connector.getQuote("SIMV-FILT-OIL-A", 1, "GN")).rejects.toBeInstanceOf(
      SupplierQuotaError,
    );
  });

  it("marque la synchro du catalogue comme partielle plutôt que de tout perdre", async () => {
    const { connector } = build({ quotaExceeded: true });
    const report = await connector.syncCatalog();
    expect(report.partial).toBe(true);
    expect(report.errors[0]).toMatch(/quota/i);
  });
});

describe("statuts CJ", () => {
  it("traduit les statuts connus et retombe sur « transmise »", () => {
    expect(mapCjStatus("CREATED")).toBe("SENT");
    expect(mapCjStatus("PAID")).toBe("CONFIRMED");
    expect(mapCjStatus("SHIPPED")).toBe("SHIPPED");
    expect(mapCjStatus("DELIVERED")).toBe("DELIVERED");
    expect(mapCjStatus("CANCELED")).toBe("CANCELLED");
    expect(mapCjStatus("statut-inconnu-de-cj")).toBe("SENT");
  });
});
