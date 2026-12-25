/**
 * Authentification du back-office.
 *
 * Trois rôles : acheteur, vendeur, administrateur. Les deux back-offices sont
 * fermés par ce seul point d'entrée — un vendeur ne voit que ses propres
 * commandes et ses propres pièces, jamais celles d'un autre fournisseur.
 */

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User, UserRole } from "@prisma/client";
import { prisma } from "./db";

export const SESSION_COOKIE = "djoli_session";
const SESSION_DAYS = 14;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  return bcrypt.compare(plain, hashed);
}

export async function signIn(
  identifier: string,
  password: string,
): Promise<{ ok: true; user: User } | { ok: false; message: string }> {
  const trimmed = identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: trimmed.toLowerCase() },
        { phone: trimmed.replace(/\s+/g, "") },
      ],
    },
  });

  // Message identique dans les deux cas : ne pas révéler quels comptes existent.
  const refus = { ok: false as const, message: "Identifiants incorrects." };
  if (!user || !user.password) return refus;
  if (!(await verifyPassword(password, user.password))) return refus;
  if (user.role === "BUYER") {
    return { ok: false, message: "Ce compte n'a pas accès au back-office." };
  }

  const token = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: {
      token,
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
    },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });

  return { ok: true, user };
}

export async function signOut() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token } });
    store.delete(SESSION_COOKIE);
  }
}

export async function currentUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
}

/** Garde de page : renvoie l'utilisateur ou redirige vers la connexion. */
export async function requireRole(role: UserRole): Promise<User> {
  const user = await currentUser();
  if (!user) redirect(`/connexion?suite=${role === "ADMIN" ? "/admin" : "/vendeur"}`);
  if (user.role !== role) {
    // Un admin peut tout voir ; un vendeur n'entre pas dans l'administration.
    if (!(role === "VENDOR" && user.role === "ADMIN")) {
      redirect("/connexion?erreur=acces");
    }
  }
  return user;
}

/**
 * Fournisseurs qu'un utilisateur a le droit de piloter.
 * Un administrateur les voit tous ; un vendeur ne voit que les siens.
 */
export async function supplierIdsFor(user: User): Promise<string[] | "ALL"> {
  if (user.role === "ADMIN") return "ALL";
  const suppliers = await prisma.supplier.findMany({
    where: { ownerId: user.id },
    select: { id: true },
  });
  return suppliers.map((supplier) => supplier.id);
}

/** Journal d'audit : toute action du back-office laisse une trace. */
export async function audit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId?: string,
  before?: unknown,
  after?: unknown,
) {
  await prisma.auditLog.create({
    data: {
      actorId,
      action,
      targetType,
      targetId,
      before: before === undefined ? undefined : JSON.parse(JSON.stringify(before)),
      after: after === undefined ? undefined : JSON.parse(JSON.stringify(after)),
    },
  });
}
