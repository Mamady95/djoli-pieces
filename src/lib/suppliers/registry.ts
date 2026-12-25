/**
 * Registre des connecteurs : donne le bon connecteur pour un fournisseur.
 *
 * C'est le seul endroit du portail qui sait qu'un fournisseur peut être CJ
 * plutôt qu'un garage de Conakry. Partout ailleurs, on manipule un
 * `SupplierConnector`.
 */

import { prisma } from "../db";
import { decryptSecret } from "../crypto";
import { CjClient } from "./cj/client";
import { CjConnector } from "./cj";
import { createCjSimulator } from "./cj/simulator";
import { ManualVendorConnector, type VendorNotifier } from "./manual";
import { PrismaCatalogSink } from "./prisma-sink";
import { SupplierError, type SupplierConnector } from "./types";

async function credential(supplierId: string, key: string): Promise<string | null> {
  const row = await prisma.supplierCredential.findUnique({
    where: { supplierId_key: { supplierId, key } },
  });
  return row ? decryptSecret(row.valueEncrypted) : null;
}

export async function connectorFor(
  supplierId: string,
  options: { notifier?: VendorNotifier } = {},
): Promise<SupplierConnector> {
  const supplier = await prisma.supplier.findUnique({
    where: { id: supplierId },
    include: { zones: { where: { active: true }, select: { country: true } } },
  });
  if (!supplier) throw new SupplierError(supplierId, "Fournisseur inconnu");

  const zones = supplier.zones.map((zone) => zone.country);

  switch (supplier.type) {
    case "MANUAL":
      return new ManualVendorConnector(supplier.id, options.notifier);

    case "CJ": {
      const email = await credential(supplier.id, "email");
      const apiKey = await credential(supplier.id, "api_key");
      if (!supplier.simulationMode && (!email || !apiKey)) {
        throw new SupplierError(
          supplier.id,
          "Identifiants CJ manquants (email + api_key)",
        );
      }
      const client = new CjClient({
        supplierId: supplier.id,
        // En simulation, le faux serveur se contente d'identifiants non vides :
        // aucune vraie clé n'est nécessaire, et aucune n'est inventée.
        email: email ?? "simulation@djolipieces.com",
        apiKey: apiKey ?? "simulation",
        fetchImpl: supplier.simulationMode ? createCjSimulator() : undefined,
        tokenStore: {
          async read() {
            const row = await prisma.supplierCredential.findUnique({
              where: { supplierId_key: { supplierId: supplier.id, key: "access_token" } },
            });
            if (!row || !row.expiresAt) return null;
            return { accessToken: decryptSecret(row.valueEncrypted), expiresAt: row.expiresAt };
          },
          async write(token) {
            const { encryptSecret } = await import("../crypto");
            await prisma.supplierCredential.upsert({
              where: { supplierId_key: { supplierId: supplier.id, key: "access_token" } },
              update: {
                valueEncrypted: encryptSecret(token.accessToken),
                expiresAt: token.expiresAt,
              },
              create: {
                supplierId: supplier.id,
                key: "access_token",
                valueEncrypted: encryptSecret(token.accessToken),
                expiresAt: token.expiresAt,
              },
            });
          },
        },
      });
      return new CjConnector(supplier.id, client, new PrismaCatalogSink(), { zones });
    }

    // Phases suivantes : Inter Cars (Europe), Turn 14 (USA), Shopify, AliExpress.
    // Chacun sera une implémentation de plus, sans toucher au reste du portail.
    default:
      throw new SupplierError(
        supplier.id,
        `Connecteur non implémenté pour le type ${supplier.type}`,
      );
  }
}
