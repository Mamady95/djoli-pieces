/**
 * Le connecteur fournisseur.
 *
 * Même principe que le workflow n8n « Agent Ventes global » : une porte
 * d'entrée par plateforme, un normaliseur, puis un cœur commun qui ignore à
 * qui il parle. Ici la porte d'entrée est une classe, le normaliseur est la
 * conversion vers les types ci-dessous, et le cœur commun est le reste du
 * portail.
 *
 * Ajouter un fournisseur = écrire une implémentation de `SupplierConnector`
 * et l'enregistrer dans le registre. Rien d'autre à changer.
 */

export type Money = {
  /** Entier en unité mineure. */
  minor: number;
  currency: string;
};

/** Ce que le connecteur sait faire. Tous ne savent pas tout. */
export type ConnectorCapabilities = {
  /** Peut importer un catalogue par API. Faux pour un vendeur manuel. */
  catalog: boolean;
  /** Peut rafraîchir les quantités par API. */
  stock: boolean;
  /** Peut donner un prix et un délai en temps réel pour une destination. */
  liveQuote: boolean;
  /** Peut recevoir une commande par API. Faux pour un vendeur manuel : on le
   *  notifie, et c'est lui qui confirme dans son back-office. */
  orderApi: boolean;
  /** Pousse des événements (webhooks) au lieu d'attendre qu'on l'interroge. */
  webhooks: boolean;
};

export type CatalogItem = {
  /** Référence chez le fournisseur. */
  sku: string;
  /** Référence de la pièce (OEM ou équipementier) si le fournisseur la donne. */
  reference?: string;
  equivalentReferences?: string[];
  name: string;
  description?: string;
  brand?: string;
  categoryPath?: string[];
  variantLabel?: string;
  cost: Money;
  stock: number;
  /** Vrai si le fournisseur plafonne la quantité renvoyée (Inter Cars : 10). */
  stockCapped?: boolean;
  weightGrams?: number;
  images?: string[];
  /** Compatibilités véhicule déclarées, souvent approximatives. */
  fitmentNotes?: string[];
  tecdocId?: string;
};

export type StockLevel = {
  sku: string;
  stock: number;
  stockCapped?: boolean;
  cost?: Money;
};

export type Quote = {
  sku: string;
  quantity: number;
  available: boolean;
  /** Quantité réellement disponible au moment de l'appel. */
  stock: number;
  cost: Money;
  shipping: Money;
  leadTimeMinDays: number;
  leadTimeMaxDays: number;
  /** Méthode d'expédition retenue, quand le fournisseur en propose plusieurs. */
  shippingMethod?: string;
};

export type PlaceOrderInput = {
  /** Numéro de commande Djoli, transmis au fournisseur comme référence. */
  reference: string;
  destination: {
    country: string;
    city: string;
    line1: string;
    line2?: string;
    postalCode?: string;
    fullName: string;
    phone: string;
    email?: string;
  };
  lines: Array<{ sku: string; quantity: number }>;
  shippingMethod?: string;
  /** Note transmise au fournisseur (marque blanche, instructions). */
  note?: string;
};

export type PlacedOrder = {
  externalRef: string;
  cost: Money;
  shippingMethod?: string;
  /** Certains fournisseurs créent la commande impayée : il faut la régler. */
  requiresPayment?: boolean;
};

export type RemoteOrderStatus = {
  externalRef: string;
  /** Statut normalisé, aligné sur l'enum SupplierOrderStatus de Prisma. */
  status:
    | "PENDING"
    | "SENT"
    | "CONFIRMED"
    | "REJECTED"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED";
  carrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  /** Motif de refus, à remonter tel quel au service client. */
  reason?: string;
};

export type SyncReport = {
  itemsSeen: number;
  itemsChanged: number;
  requestsUsed: number;
  errors: string[];
  /** Vrai si la synchro s'est arrêtée avant la fin (quota, erreur). */
  partial: boolean;
};

export type CancelResult = {
  cancelled: boolean;
  reason?: string;
};

export interface SupplierConnector {
  readonly supplierId: string;
  readonly capabilities: ConnectorCapabilities;

  /** Pays desservis par ce fournisseur. Filtre le catalogue à l'affichage. */
  shippingZones(): Promise<string[]>;

  /** Import ou mise à jour du catalogue. Respecte le quota du fournisseur. */
  syncCatalog(options?: { since?: Date; limit?: number }): Promise<SyncReport>;

  /** Rafraîchissement des quantités, plus fréquent que le catalogue complet. */
  syncStock(skus?: string[]): Promise<SyncReport>;

  /**
   * Prix, port et délai en temps réel. Appelé à l'ajout au panier ET au
   * paiement : une synchro planifiée est toujours en retard sur la réalité,
   * c'est la seule vérification qui engage réellement le fournisseur.
   */
  getQuote(
    sku: string,
    quantity: number,
    destinationCountry: string,
  ): Promise<Quote>;

  placeOrder(input: PlaceOrderInput): Promise<PlacedOrder>;

  getOrderStatus(externalRef: string): Promise<RemoteOrderStatus>;

  cancelOrder(externalRef: string): Promise<CancelResult>;
}

/** Erreur d'un fournisseur, distinguée d'un bug du portail. */
export class SupplierError extends Error {
  constructor(
    public readonly supplierId: string,
    message: string,
    public readonly cause?: unknown,
    /** Vrai si réessayer plus tard a une chance d'aboutir. */
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "SupplierError";
  }
}

/** Quota dépassé : dépasser une limite peut faire suspendre un compte revendeur. */
export class SupplierQuotaError extends SupplierError {
  constructor(supplierId: string, message: string, public readonly retryAfter?: Date) {
    super(supplierId, message, undefined, true);
    this.name = "SupplierQuotaError";
  }
}
