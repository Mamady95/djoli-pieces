/**
 * Puits de catalogue qui écrit dans Prisma.
 *
 * Il fait le pont entre ce qu'un fournisseur renvoie (une fiche plate avec un
 * SKU) et le modèle du portail (une pièce canonique + une offre par
 * fournisseur). C'est ici que se joue le regroupement : deux fournisseurs qui
 * vendent la même référence doivent se retrouver sur la même pièce, sinon
 * l'acheteur ne peut pas comparer.
 */

import { prisma } from "../db";
import type { CatalogSink } from "./sink";
import type { CatalogItem, StockLevel } from "./types";

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export class PrismaCatalogSink implements CatalogSink {
  private categoryCache = new Map<string, string>();
  private brandCache = new Map<string, string>();

  private async resolveCategory(path: string[] | undefined): Promise<string | null> {
    if (!path || path.length === 0) return null;
    let parentId: string | null = null;
    let slugPrefix = "";

    for (const name of path) {
      slugPrefix = slugPrefix ? `${slugPrefix}-${slugify(name)}` : slugify(name);
      const cached = this.categoryCache.get(slugPrefix);
      if (cached) {
        parentId = cached;
        continue;
      }
      const category: { id: string } = await prisma.category.upsert({
        where: { slug: slugPrefix },
        update: {},
        create: { name, slug: slugPrefix, parentId },
      });
      this.categoryCache.set(slugPrefix, category.id);
      parentId = category.id;
    }
    return parentId;
  }

  private async resolveBrand(name: string | undefined): Promise<string | null> {
    if (!name) return null;
    const slug = slugify(name);
    const cached = this.brandCache.get(slug);
    if (cached) return cached;
    const brand = await prisma.brand.upsert({
      where: { slug },
      update: {},
      create: { name, slug },
    });
    this.brandCache.set(slug, brand.id);
    return brand.id;
  }

  /** Deux fournisseurs peuvent nommer la meme piece pareil : on suffixe. */
  private async uniqueSlug(base: string): Promise<string> {
    const candidate = base || "piece";
    const taken = await prisma.product.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
    return `${candidate.slice(0, 92)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  async upsertItems(supplierId: string, items: CatalogItem[]): Promise<number> {
    let changed = 0;

    for (const item of items) {
      const categoryId = await this.resolveCategory(item.categoryPath);
      const brandId = await this.resolveBrand(item.brand);
      // Sans référence constructeur, le SKU fournisseur fait office de
      // référence : la pièce ne sera pas regroupée avec celle d'un autre
      // fournisseur tant que la référence réelle n'est pas connue.
      const reference = item.reference ?? item.sku;

      // Pas d'upsert sur (reference, brandId) : en SQL deux NULL ne sont pas
      // egaux, donc une piece sans equipementier connu — le cas de la plupart
      // des fiches CJ — ne serait jamais retrouvee et serait recreee a chaque
      // synchro. On cherche d'abord, on cree ensuite.
      const existing = await prisma.product.findFirst({
        where: { reference, brandId },
        select: { id: true },
      });

      const product = existing
        ? await prisma.product.update({
            where: { id: existing.id },
            data: {
              name: item.name,
              description: item.description,
              categoryId: categoryId ?? undefined,
              tecdocId: item.tecdocId,
              weightGrams: item.weightGrams,
            },
          })
        : await prisma.product.create({
            data: {
              reference,
              slug: await this.uniqueSlug(
                `${slugify(reference)}-${slugify(item.name)}`.slice(0, 100),
              ),
              name: item.name,
              description: item.description,
              brandId,
              categoryId,
              tecdocId: item.tecdocId,
              weightGrams: item.weightGrams,
            },
          });

      if (item.images?.length) {
        const existing = await prisma.productImage.count({ where: { productId: product.id } });
        if (existing === 0) {
          await prisma.productImage.createMany({
            data: item.images.slice(0, 8).map((url, position) => ({
              productId: product.id,
              url,
              position,
            })),
          });
        }
      }

      for (const equivalent of item.equivalentReferences ?? []) {
        await prisma.productReference.upsert({
          where: { productId_reference: { productId: product.id, reference: equivalent } },
          update: {},
          create: { productId: product.id, reference: equivalent, kind: "EQUIVALENT" },
        });
      }

      await prisma.offer.upsert({
        where: { supplierId_sku: { supplierId, sku: item.sku } },
        update: {
          productId: product.id,
          variantLabel: item.variantLabel,
          costMinor: item.cost.minor,
          currency: item.cost.currency,
          stockCapped: item.stockCapped ?? false,
          priceSyncedAt: new Date(),
          active: true,
        },
        create: {
          productId: product.id,
          supplierId,
          sku: item.sku,
          variantLabel: item.variantLabel,
          costMinor: item.cost.minor,
          currency: item.cost.currency,
          stock: item.stock,
          stockCapped: item.stockCapped ?? false,
          stockSyncedAt: item.stock > 0 ? new Date() : null,
          priceSyncedAt: new Date(),
        },
      });
      changed += 1;
    }

    return changed;
  }

  async updateStock(supplierId: string, levels: StockLevel[]): Promise<number> {
    let changed = 0;
    for (const level of levels) {
      const result = await prisma.offer.updateMany({
        where: { supplierId, sku: level.sku },
        data: {
          stock: level.stock,
          stockCapped: level.stockCapped ?? undefined,
          stockSyncedAt: new Date(),
          ...(level.cost
            ? { costMinor: level.cost.minor, currency: level.cost.currency, priceSyncedAt: new Date() }
            : {}),
        },
      });
      changed += result.count;
    }
    return changed;
  }

  /**
   * Une offre absente d'une synchro complète n'est pas supprimée mais
   * désactivée : un historique de commande doit rester lisible, et un
   * fournisseur remet parfois une référence en ligne.
   */
  async deactivateMissing(supplierId: string, seenSkus: string[]): Promise<number> {
    const result = await prisma.offer.updateMany({
      where: { supplierId, sku: { notIn: seenSkus }, active: true },
      data: { active: false },
    });
    return result.count;
  }
}
