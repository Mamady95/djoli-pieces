/**
 * Connecteur « vendeur manuel ».
 *
 * Pour les garages, importateurs et boutiques sans API : le vendeur publie ses
 * pièces dans son back-office, et c'est lui qui confirme et saisit le suivi.
 * Djoli ne fait que lui notifier la commande.
 *
 * C'est le premier connecteur à exister, parce qu'il ne dépend d'aucune API
 * tierce ni d'aucun compte revendeur : il permet de valider tout le flux
 * (panier → commande → confirmation → suivi → livraison) avant d'attendre quoi
 * que ce soit d'un distributeur.
 */

import { prisma } from "../db";
import {
  SupplierError,
  type CancelResult,
  type ConnectorCapabilities,
  type PlaceOrderInput,
  type PlacedOrder,
  type Quote,
  type RemoteOrderStatus,
  type SupplierConnector,
  type SyncReport,
} from "./types";

const EMPTY_REPORT: SyncReport = {
  itemsSeen: 0,
  itemsChanged: 0,
  requestsUsed: 0,
  errors: [],
  partial: false,
};

export type VendorNotifier = (message: {
  supplierId: string;
  reference: string;
  lines: Array<{ sku: string; quantity: number }>;
  destination: PlaceOrderInput["destination"];
  note?: string;
}) => Promise<void>;

export class ManualVendorConnector implements SupplierConnector {
  readonly capabilities: ConnectorCapabilities = {
    catalog: false, // le vendeur saisit ou importe lui-même
    stock: false, // quantités tenues à jour à la main
    liveQuote: false, // prix et stock lus en base, pas chez un tiers
    orderApi: false, // notification, puis confirmation humaine
    webhooks: false,
  };

  constructor(
    readonly supplierId: string,
    private readonly notify?: VendorNotifier,
  ) {}

  async shippingZones(): Promise<string[]> {
    const zones = await prisma.supplierZone.findMany({
      where: { supplierId: this.supplierId, active: true },
      select: { country: true },
    });
    return zones.map((zone) => zone.country);
  }

  /** Rien à synchroniser : la source de vérité est déjà la base de Djoli. */
  async syncCatalog(): Promise<SyncReport> {
    return { ...EMPTY_REPORT };
  }

  async syncStock(): Promise<SyncReport> {
    return { ...EMPTY_REPORT };
  }

  async getQuote(
    sku: string,
    quantity: number,
    destinationCountry: string,
  ): Promise<Quote> {
    const offer = await prisma.offer.findUnique({
      where: { supplierId_sku: { supplierId: this.supplierId, sku } },
      include: { supplier: { include: { zones: true } } },
    });
    if (!offer || !offer.active) {
      throw new SupplierError(this.supplierId, `Offre introuvable : ${sku}`);
    }

    const zone = offer.supplier.zones.find(
      (candidate) => candidate.country === destinationCountry && candidate.active,
    );
    if (!zone) {
      throw new SupplierError(
        this.supplierId,
        `${offer.supplier.name} ne livre pas ${destinationCountry}`,
      );
    }

    return {
      sku,
      quantity,
      available: offer.stock >= quantity,
      stock: offer.stock,
      cost: { minor: offer.costMinor, currency: offer.currency },
      shipping: {
        minor: offer.shippingMinor ?? zone.shippingMinor,
        currency: offer.supplier.currency,
      },
      leadTimeMinDays: zone.leadTimeMinDays + offer.supplier.processingDays,
      leadTimeMaxDays: zone.leadTimeMaxDays + offer.supplier.processingDays,
    };
  }

  /**
   * « Transmettre » revient ici à notifier le vendeur : la sous-commande reste
   * en SENT jusqu'à ce qu'il confirme dans son back-office. Le délai de
   * silence de 48 h (cahier des charges § 5.1) s'applique à partir de là.
   */
  async placeOrder(input: PlaceOrderInput): Promise<PlacedOrder> {
    const offers = await prisma.offer.findMany({
      where: {
        supplierId: this.supplierId,
        sku: { in: input.lines.map((line) => line.sku) },
      },
      include: { supplier: true },
    });

    const costMinor = input.lines.reduce((sum, line) => {
      const offer = offers.find((candidate) => candidate.sku === line.sku);
      if (!offer) {
        throw new SupplierError(this.supplierId, `Offre introuvable : ${line.sku}`);
      }
      return sum + offer.costMinor * line.quantity;
    }, 0);

    await this.notify?.({
      supplierId: this.supplierId,
      reference: input.reference,
      lines: input.lines,
      destination: input.destination,
      note: input.note,
    });

    return {
      externalRef: input.reference, // pas de référence tierce : la nôtre fait foi
      cost: { minor: costMinor, currency: offers[0]?.currency ?? "GNF" },
    };
  }

  /** Le statut vient du back-office vendeur, pas d'un appel sortant. */
  async getOrderStatus(externalRef: string): Promise<RemoteOrderStatus> {
    const supplierOrder = await prisma.supplierOrder.findFirst({
      where: { supplierId: this.supplierId, externalRef },
    });
    if (!supplierOrder) {
      throw new SupplierError(this.supplierId, `Sous-commande inconnue : ${externalRef}`);
    }
    return {
      externalRef,
      status:
        supplierOrder.status === "NO_RESPONSE" || supplierOrder.status === "REFUNDED"
          ? "CANCELLED"
          : supplierOrder.status,
      carrier: supplierOrder.carrier ?? undefined,
      trackingNumber: supplierOrder.trackingNumber ?? undefined,
      trackingUrl: supplierOrder.trackingUrl ?? undefined,
      reason: supplierOrder.failureReason ?? undefined,
    };
  }

  async cancelOrder(externalRef: string): Promise<CancelResult> {
    const supplierOrder = await prisma.supplierOrder.findFirst({
      where: { supplierId: this.supplierId, externalRef },
    });
    if (!supplierOrder) return { cancelled: false, reason: "Sous-commande inconnue" };
    if (supplierOrder.status === "SHIPPED" || supplierOrder.status === "DELIVERED") {
      return { cancelled: false, reason: "Déjà expédiée" };
    }
    await prisma.supplierOrder.update({
      where: { id: supplierOrder.id },
      data: { status: "CANCELLED" },
    });
    return { cancelled: true };
  }
}
