/**
 * Client HTTP de l'API CJdropshipping 2.0.
 *
 * Chemins vérifiés sur developers.cjdropshipping.com :
 *   - POST /authentication/getAccessToken   (clé d'API dans le corps, jeton valable 180 jours)
 *   - GET  /product/listV2                  (pageNum 1-1000, pageSize 1-100)
 *   - POST /logistic/freightCalculate       (mode simple ; freightCalculateTip plus précis)
 *   - POST /shopping/order/createOrder      (commande créée impayée)
 * Les autres chemins suivent la même arborescence ; à reconfirmer dans la
 * documentation avant la mise en production du connecteur.
 *
 * Deux contraintes de CJ à respecter :
 *   - le jeton est mis en cache 24 h côté CJ : redemander un jeton plus
 *     souvent renvoie le même, inutile de le faire ;
 *   - l'appel d'authentification est limité ; on garde le jeton en base
 *     (SupplierCredential) plutôt qu'en mémoire du processus.
 */

import { SupplierError, SupplierQuotaError } from "../types";

export const CJ_BASE_URL = "https://developers.cjdropshipping.com/api2.0/v1";

export const CJ_ENDPOINTS = {
  accessToken: "/authentication/getAccessToken",
  refreshToken: "/authentication/refreshAccessToken",
  productList: "/product/listV2",
  productDetail: "/product/query",
  variantStock: "/product/stock/queryByVid",
  freight: "/logistic/freightCalculate",
  createOrder: "/shopping/order/createOrder",
  orderDetail: "/shopping/order/getOrderDetail",
  cancelOrder: "/shopping/order/deleteOrder",
} as const;

export type CjResponse<T> = {
  code: number;
  result: boolean;
  message: string;
  data: T;
  requestId?: string;
};

export type CjTokenStore = {
  read(): Promise<{ accessToken: string; expiresAt: Date } | null>;
  write(token: { accessToken: string; expiresAt: Date; refreshToken?: string }): Promise<void>;
};

export type CjClientOptions = {
  supplierId: string;
  email: string;
  apiKey: string;
  tokenStore: CjTokenStore;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
};

export class CjClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  /** Compte les appels d'une synchro, pour le journal SyncJob. */
  public requestsUsed = 0;

  constructor(private readonly options: CjClientOptions) {
    this.baseUrl = options.baseUrl ?? CJ_BASE_URL;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async accessToken(): Promise<string> {
    const cached = await this.options.tokenStore.read();
    // Marge d'une heure : un jeton qui expire pendant une synchro la fait
    // échouer à mi-parcours.
    if (cached && cached.expiresAt.getTime() - Date.now() > 3_600_000) {
      return cached.accessToken;
    }

    const response = await this.rawCall<{
      accessToken: string;
      accessTokenExpiryDate: string;
      refreshToken?: string;
    }>("POST", CJ_ENDPOINTS.accessToken, {
      body: { email: this.options.email, apiKey: this.options.apiKey },
      authenticated: false,
    });

    const expiresAt = new Date(response.accessTokenExpiryDate);
    await this.options.tokenStore.write({
      accessToken: response.accessToken,
      expiresAt: Number.isNaN(expiresAt.getTime())
        ? new Date(Date.now() + 180 * 86_400_000)
        : expiresAt,
      refreshToken: response.refreshToken,
    });
    return response.accessToken;
  }

  private async rawCall<T>(
    method: "GET" | "POST",
    path: string,
    init: {
      body?: unknown;
      query?: Record<string, string | number | undefined>;
      authenticated?: boolean;
    } = {},
  ): Promise<T> {
    const url = new URL(this.baseUrl + path);
    for (const [key, value] of Object.entries(init.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (init.authenticated !== false) {
      headers["CJ-Access-Token"] = await this.accessToken();
    }

    this.requestsUsed += 1;
    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method,
        headers,
        body: init.body ? JSON.stringify(init.body) : undefined,
      });
    } catch (cause) {
      throw new SupplierError(
        this.options.supplierId,
        `CJ injoignable (${path})`,
        cause,
        true,
      );
    }

    if (response.status === 429) {
      throw new SupplierQuotaError(
        this.options.supplierId,
        `CJ a refusé l'appel pour dépassement de quota (${path})`,
      );
    }

    const payload = (await response.json().catch(() => null)) as CjResponse<T> | null;
    if (!response.ok || !payload) {
      throw new SupplierError(
        this.options.supplierId,
        `CJ a répondu ${response.status} sur ${path}`,
        undefined,
        response.status >= 500,
      );
    }
    if (!payload.result) {
      throw new SupplierError(
        this.options.supplierId,
        `CJ : ${payload.message || "erreur inconnue"} (code ${payload.code})`,
      );
    }
    return payload.data;
  }

  get<T>(path: string, query?: Record<string, string | number | undefined>) {
    return this.rawCall<T>("GET", path, { query });
  }

  post<T>(path: string, body?: unknown) {
    return this.rawCall<T>("POST", path, { body });
  }
}
