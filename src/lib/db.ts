import { PrismaClient } from "@prisma/client";

// Un seul client par processus : en développement, le rechargement à chaud de
// Next.js recrée le module à chaque modification et épuiserait les connexions.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
