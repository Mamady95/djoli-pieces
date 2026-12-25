/**
 * Simulateur de l'API CJdropshipping.
 *
 * Il répond exactement comme l'API réelle — mêmes chemins, même enveloppe
 * { code, result, message, data }, prix en dollars sous forme de chaîne — mais
 * sans compte ni clé. Il sert à faire tourner le connecteur de bout en bout
 * avant d'avoir les identifiants : le jour où la vraie clé est saisie, seul le
 * `fetch` change, pas une ligne du connecteur.
 *
 * Les données sont inventées. Rien ici ne doit jamais être présenté comme un
 * vrai catalogue : le back-office affiche « mode simulation » partout où ces
 * données apparaissent.
 */

import { CJ_ENDPOINTS } from "./client";

type SimProduct = {
  pid: string;
  productSku: string;
  productNameEn: string;
  categoryName: string;
  productImage: string;
  productWeight: string;
  sellPrice: string;
  variants: Array<{
    vid: string;
    variantSku: string;
    variantNameEn: string;
    variantSellPrice: string;
    variantWeight: string;
    /** Stock de référence ; la quantité réellement servie oscille autour. */
    baseStock: number;
  }>;
};

/** Petit hachage stable : même entrée, même sortie, sans dépendance. */
function hash(input: string): number {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

const IMAGE = "https://cf.cjdropshipping.com/simulation/";

export const SIMULATED_CATALOG: SimProduct[] = [
  {
    pid: "SIM-2A3B4C", productSku: "CJSIM-FILT-OIL", productNameEn: "Filtre à huile moteur",
    categoryName: "Automobiles & Motos > Pièces moteur > Filtration",
    productImage: `${IMAGE}filtre-huile.jpg`, productWeight: "280", sellPrice: "3.90",
    variants: [
      { vid: "SIMV-FILT-OIL-A", variantSku: "CJSIM-FILT-OIL-A", variantNameEn: "Toyota / Nissan essence", variantSellPrice: "3.90", variantWeight: "280", baseStock: 420 },
      { vid: "SIMV-FILT-OIL-B", variantSku: "CJSIM-FILT-OIL-B", variantNameEn: "Hyundai / Kia diesel", variantSellPrice: "4.40", variantWeight: "300", baseStock: 185 },
    ],
  },
  {
    pid: "SIM-5D6E7F", productSku: "CJSIM-FILT-AIR", productNameEn: "Filtre à air",
    categoryName: "Automobiles & Motos > Pièces moteur > Filtration",
    productImage: `${IMAGE}filtre-air.jpg`, productWeight: "450", sellPrice: "5.20",
    variants: [
      { vid: "SIMV-FILT-AIR-A", variantSku: "CJSIM-FILT-AIR-A", variantNameEn: "Toyota Corolla 2007-2013", variantSellPrice: "5.20", variantWeight: "450", baseStock: 96 },
    ],
  },
  {
    pid: "SIM-8G9H0I", productSku: "CJSIM-PLAQ-AV", productNameEn: "Plaquettes de frein avant (jeu de 4)",
    categoryName: "Automobiles & Motos > Freinage > Plaquettes",
    productImage: `${IMAGE}plaquettes.jpg`, productWeight: "1250", sellPrice: "14.80",
    variants: [
      { vid: "SIMV-PLAQ-AV-A", variantSku: "CJSIM-PLAQ-AV-A", variantNameEn: "Toyota Hilux / Fortuner", variantSellPrice: "16.90", variantWeight: "1400", baseStock: 58 },
      { vid: "SIMV-PLAQ-AV-B", variantSku: "CJSIM-PLAQ-AV-B", variantNameEn: "Peugeot 206 / 307", variantSellPrice: "14.80", variantWeight: "1250", baseStock: 73 },
      { vid: "SIMV-PLAQ-AV-C", variantSku: "CJSIM-PLAQ-AV-C", variantNameEn: "Hyundai Accent / Elantra", variantSellPrice: "13.50", variantWeight: "1180", baseStock: 12 },
    ],
  },
  {
    pid: "SIM-1J2K3L", productSku: "CJSIM-BOUGIE", productNameEn: "Bougies d'allumage iridium (jeu de 4)",
    categoryName: "Automobiles & Motos > Pièces moteur > Allumage",
    productImage: `${IMAGE}bougies.jpg`, productWeight: "320", sellPrice: "11.40",
    variants: [
      { vid: "SIMV-BOUGIE-A", variantSku: "CJSIM-BOUGIE-A", variantNameEn: "Pas 14 mm", variantSellPrice: "11.40", variantWeight: "320", baseStock: 240 },
      { vid: "SIMV-BOUGIE-B", variantSku: "CJSIM-BOUGIE-B", variantNameEn: "Pas 16 mm", variantSellPrice: "12.60", variantWeight: "330", baseStock: 7 },
    ],
  },
  {
    pid: "SIM-4M5N6O", productSku: "CJSIM-AMORT", productNameEn: "Amortisseur avant (à l'unité)",
    categoryName: "Automobiles & Motos > Suspension > Amortisseurs",
    productImage: `${IMAGE}amortisseur.jpg`, productWeight: "3400", sellPrice: "32.00",
    variants: [
      { vid: "SIMV-AMORT-A", variantSku: "CJSIM-AMORT-A", variantNameEn: "Toyota Corolla", variantSellPrice: "32.00", variantWeight: "3400", baseStock: 34 },
      { vid: "SIMV-AMORT-B", variantSku: "CJSIM-AMORT-B", variantNameEn: "Toyota Hilux", variantSellPrice: "46.50", variantWeight: "4100", baseStock: 19 },
    ],
  },
  {
    pid: "SIM-7P8Q9R", productSku: "CJSIM-COURROIE", productNameEn: "Kit de distribution",
    categoryName: "Automobiles & Motos > Pièces moteur > Distribution",
    productImage: `${IMAGE}distribution.jpg`, productWeight: "1900", sellPrice: "41.00",
    variants: [
      { vid: "SIMV-COURROIE-A", variantSku: "CJSIM-COURROIE-A", variantNameEn: "Renault 1.5 dCi", variantSellPrice: "41.00", variantWeight: "1900", baseStock: 26 },
    ],
  },
  {
    pid: "SIM-0S1T2U", productSku: "CJSIM-ALTERN", productNameEn: "Alternateur reconditionné 90 A",
    categoryName: "Automobiles & Motos > Électricité > Alternateurs",
    productImage: `${IMAGE}alternateur.jpg`, productWeight: "5200", sellPrice: "78.00",
    variants: [
      { vid: "SIMV-ALTERN-A", variantSku: "CJSIM-ALTERN-A", variantNameEn: "Toyota 12 V", variantSellPrice: "78.00", variantWeight: "5200", baseStock: 9 },
      { vid: "SIMV-ALTERN-B", variantSku: "CJSIM-ALTERN-B", variantNameEn: "Nissan 12 V", variantSellPrice: "82.00", variantWeight: "5400", baseStock: 0 },
    ],
  },
  {
    pid: "SIM-3V4W5X", productSku: "CJSIM-ESSUIE", productNameEn: "Balais d'essuie-glace (paire)",
    categoryName: "Automobiles & Motos > Carrosserie > Essuie-glaces",
    productImage: `${IMAGE}essuie-glace.jpg`, productWeight: "380", sellPrice: "6.10",
    variants: [
      { vid: "SIMV-ESSUIE-A", variantSku: "CJSIM-ESSUIE-A", variantNameEn: "550 mm + 450 mm", variantSellPrice: "6.10", variantWeight: "380", baseStock: 310 },
    ],
  },
];

/** Transporteurs proposés par destination, prix en dollars. */
const CARRIERS: Record<string, Array<{ logisticName: string; price: number; aging: string }>> = {
  GN: [
    { logisticName: "CJPacket Afrique", price: 9.8, aging: "15-25 jours" },
    { logisticName: "DHL Express", price: 38.5, aging: "6-9 jours" },
  ],
  CI: [
    { logisticName: "CJPacket Afrique", price: 8.5, aging: "12-20 jours" },
    { logisticName: "DHL Express", price: 34.0, aging: "5-8 jours" },
  ],
  SN: [
    { logisticName: "CJPacket Afrique", price: 8.5, aging: "12-20 jours" },
    { logisticName: "DHL Express", price: 34.0, aging: "5-8 jours" },
  ],
  ML: [{ logisticName: "CJPacket Afrique", price: 9.2, aging: "14-22 jours" }],
};

/** Commandes créées pendant la session, pour faire évoluer leur statut. */
const orders = new Map<string, { createdAt: number; reference: string }>();

export type CjSimulatorOptions = {
  /** Horloge injectable : les tests figent le temps, la démo utilise Date.now. */
  now?: () => number;
  /** Fait répondre 429 à tous les appels, pour éprouver la gestion de quota. */
  quotaExceeded?: boolean;
  /** Vitesse d'avancement d'une commande, en minutes par étape. */
  minutesPerOrderStep?: number;
};

function ok(data: unknown): Response {
  return new Response(
    JSON.stringify({ code: 200, result: true, message: "Success", data }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function ko(message: string, code = 1600200): Response {
  return new Response(JSON.stringify({ code, result: false, message, data: null }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Quantité disponible d'une variante à un instant donné.
 *
 * Elle oscille autour du stock de référence et change de minute en minute :
 * c'est ce qui permet de voir, dans le back-office, qu'un rafraîchissement de
 * stock sert à quelque chose.
 */
export function simulatedStock(vid: string, now: number): number {
  const base = SIMULATED_CATALOG.flatMap((product) => product.variants).find(
    (variant) => variant.vid === vid || variant.variantSku === vid,
  )?.baseStock;
  if (base === undefined) return 0;
  if (base === 0) return 0;

  const minute = Math.floor(now / 60_000);
  const swing = hash(`${vid}:${minute}`) % Math.max(2, Math.ceil(base * 0.08));
  const direction = hash(`${vid}:${minute}:sens`) % 2 === 0 ? 1 : -1;
  return Math.max(0, base + direction * swing);
}

/** Entrepôts CJ, pour que la réponse ait la même forme que la vraie. */
function stockRows(vid: string, now: number) {
  const total = simulatedStock(vid, now);
  const chine = Math.round(total * 0.7);
  return [
    { areaEn: "China Warehouse", storageNum: chine },
    { areaEn: "Germany Warehouse", storageNum: total - chine },
  ];
}

/**
 * Renvoie une fonction compatible `fetch` qui répond comme CJdropshipping.
 * À passer au `CjClient` via `fetchImpl`.
 */
export function createCjSimulator(options: CjSimulatorOptions = {}): typeof fetch {
  const now = options.now ?? (() => Date.now());
  const step = (options.minutesPerOrderStep ?? 2) * 60_000;

  return async function simulatedFetch(input: RequestInfo | URL, init?: RequestInit) {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const path = url.pathname.replace(/^.*\/api2\.0\/v1/, "");
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (options.quotaExceeded) {
      return new Response(JSON.stringify({ code: 429, result: false, message: "Too many requests" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      });
    }

    switch (path) {
      case CJ_ENDPOINTS.accessToken: {
        if (!body.email || !body.apiKey) return ko("email and apiKey are required");
        return ok({
          accessToken: `SIM-TOKEN-${hash(String(body.email)).toString(16)}`,
          accessTokenExpiryDate: new Date(now() + 180 * 86_400_000).toISOString(),
          refreshToken: "SIM-REFRESH",
        });
      }

      case CJ_ENDPOINTS.productList: {
        const pageNum = Number(url.searchParams.get("pageNum") ?? 1);
        const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
        const start = (pageNum - 1) * pageSize;
        return ok({
          total: SIMULATED_CATALOG.length,
          pageNum,
          pageSize,
          list: SIMULATED_CATALOG.slice(start, start + pageSize).map((product) => ({
            ...product,
            variants: product.variants.map(({ baseStock: _ignored, ...variant }) => variant),
          })),
        });
      }

      case CJ_ENDPOINTS.variantStock: {
        const vid = url.searchParams.get("vid") ?? "";
        return ok(stockRows(vid, now()));
      }

      case CJ_ENDPOINTS.freight: {
        const destination = String(body.endCountryCode ?? "").toUpperCase();
        const carriers = CARRIERS[destination];
        if (!carriers) return ok([]);
        const quantity = (body.products ?? []).reduce(
          (sum: number, line: { quantity?: number }) => sum + (line.quantity ?? 1),
          0,
        );
        return ok(
          carriers.map((carrier) => ({
            logisticName: carrier.logisticName,
            // Le port augmente avec la quantité, comme chez CJ.
            logisticPrice: (carrier.price + (quantity - 1) * carrier.price * 0.35).toFixed(2),
            logisticAging: carrier.aging,
          })),
        );
      }

      case CJ_ENDPOINTS.createOrder: {
        const lines: Array<{ vid: string; quantity: number }> = body.products ?? [];
        if (lines.length === 0) return ko("products is required");
        for (const line of lines) {
          if (simulatedStock(line.vid, now()) < line.quantity) {
            return ko(`Insufficient inventory for ${line.vid}`, 1600300);
          }
        }
        const orderId = `SIMORD${hash(String(body.orderNumber) + now()).toString(16).toUpperCase().slice(0, 10)}`;
        orders.set(orderId, { createdAt: now(), reference: String(body.orderNumber ?? "") });

        const amount = lines.reduce((sum, line) => {
          const variant = SIMULATED_CATALOG.flatMap((product) => product.variants).find(
            (candidate) => candidate.vid === line.vid,
          );
          return sum + Number(variant?.variantSellPrice ?? 0) * line.quantity;
        }, 0);
        return ok({ orderId, orderNumber: body.orderNumber, orderAmount: amount.toFixed(2) });
      }

      case CJ_ENDPOINTS.orderDetail: {
        const orderId = url.searchParams.get("orderId") ?? "";
        const order = orders.get(orderId);
        if (!order) return ko(`Order ${orderId} not found`, 1600404);

        // La commande avance toute seule : créée impayée, puis payée, puis
        // expédiée. C'est ce qui permet d'éprouver la reprise de statut.
        const elapsed = now() - order.createdAt;
        const stage = Math.min(3, Math.floor(elapsed / step));
        const status = ["CREATED", "PAID", "SHIPPED", "DELIVERED"][stage];
        return ok({
          orderId,
          orderNumber: order.reference,
          orderStatus: status,
          logisticName: "CJPacket Afrique",
          trackNumber: stage >= 2 ? `CJS${hash(orderId).toString().slice(0, 10)}CN` : undefined,
        });
      }

      case CJ_ENDPOINTS.cancelOrder: {
        const orderId = String(body.orderId ?? "");
        if (!orders.has(orderId)) return ko(`Order ${orderId} not found`, 1600404);
        orders.delete(orderId);
        return ok(true);
      }

      default:
        return new Response(
          JSON.stringify({ code: 404, result: false, message: `Unknown path ${path}`, data: null }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        );
    }
  };
}

/** Vide les commandes simulées (tests). */
export function resetCjSimulator() {
  orders.clear();
}
