/**
 * Chiffrement des identifiants fournisseurs.
 *
 * Les clés d'API des fournisseurs ne sont jamais stockées en clair : une fuite
 * de la base ne doit pas donner accès aux comptes revendeur, dont la
 * suspension arrêterait le portail.
 *
 * AES-256-GCM, clé dans SUPPLIER_CREDENTIALS_KEY (32 octets en base64).
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

function key(): Buffer {
  const raw = process.env.SUPPLIER_CREDENTIALS_KEY;
  if (!raw) {
    throw new Error(
      "SUPPLIER_CREDENTIALS_KEY manquante. Générer avec : openssl rand -base64 32",
    );
  }
  const buffer = Buffer.from(raw, "base64");
  if (buffer.length !== 32) {
    throw new Error(
      `SUPPLIER_CREDENTIALS_KEY doit faire 32 octets, reçu ${buffer.length}`,
    );
  }
  return buffer;
}

/** Renvoie `iv:tag:données`, le tout en base64. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decryptSecret(stored: string): string {
  const [ivPart, tagPart, dataPart] = stored.split(":");
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Identifiant chiffré illisible");
  }
  const decipher = createDecipheriv(ALGORITHM, key(), Buffer.from(ivPart, "base64"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
