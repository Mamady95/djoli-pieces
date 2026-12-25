/**
 * Là où atterrissent les données d'un fournisseur.
 *
 * Les connecteurs ne touchent pas la base directement : ils poussent des
 * `CatalogItem` et des `StockLevel` normalisés dans un « puits ». Celui de
 * production écrit dans Prisma ; les tests en utilisent un faux, ce qui permet
 * de vérifier un connecteur sans base de données.
 */

import type { CatalogItem, StockLevel } from "./types";

export interface CatalogSink {
  /** Crée ou met à jour les pièces et les offres. Renvoie le nombre de lignes
   *  réellement modifiées, pour le journal de synchronisation. */
  upsertItems(supplierId: string, items: CatalogItem[]): Promise<number>;
  /** Met à jour les quantités seules, sans toucher au reste de la fiche. */
  updateStock(supplierId: string, levels: StockLevel[]): Promise<number>;
  /** Désactive les offres absentes de la dernière synchro complète. */
  deactivateMissing?(supplierId: string, seenSkus: string[]): Promise<number>;
}

/** Puits en mémoire, pour les tests et les essais à blanc. */
export class InMemoryCatalogSink implements CatalogSink {
  public items = new Map<string, CatalogItem>();
  public stock = new Map<string, StockLevel>();

  async upsertItems(_supplierId: string, items: CatalogItem[]): Promise<number> {
    for (const item of items) this.items.set(item.sku, item);
    return items.length;
  }

  async updateStock(_supplierId: string, levels: StockLevel[]): Promise<number> {
    for (const level of levels) this.stock.set(level.sku, level);
    return levels.length;
  }
}
