import Link from "next/link";
import type { User } from "@prisma/client";

/** Bandeau de message après une action. */
export function Flash({ msg, err }: { msg?: string; err?: string }) {
  if (!msg && !err) return null;
  return (
    <p
      className={`mb-4 rounded-xl px-4 py-3 text-sm ring-1 ${
        err
          ? "bg-brique-50 text-brique-600 ring-brique-600/20"
          : "bg-vert-50 text-vert-700 ring-vert-600/20"
      }`}
    >
      {err ?? msg}
    </p>
  );
}

export type NavItem = { href: string; label: string };

export function BackOfficeShell({
  user,
  nav,
  title,
  logout,
  children,
}: {
  user: User;
  nav: NavItem[];
  title: string;
  logout: () => Promise<void>;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-nuit-50">
      <header className="bg-nuit-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex h-9 w-9 items-center justify-center rounded-lg bg-ambre-400 font-bold text-nuit-900">
              DP
            </Link>
            <div>
              <p className="font-semibold leading-tight">{title}</p>
              <p className="text-xs text-nuit-400">
                {user.email ?? user.phone} · {user.role === "ADMIN" ? "administration" : "vendeur"}
              </p>
            </div>
          </div>
          <form action={logout}>
            <button className="rounded-lg bg-nuit-700 px-3 py-2 text-sm hover:bg-nuit-600">
              Se déconnecter
            </button>
          </form>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-4 overflow-x-auto px-4 pb-3 text-sm text-nuit-200">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="whitespace-nowrap hover:text-white">
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

export function Card({
  title,
  value,
  hint,
  tone = "normal",
  href,
}: {
  title: string;
  value: string | number;
  hint?: string;
  tone?: "normal" | "alerte" | "ok";
  href?: string;
}) {
  const tones = {
    normal: "bg-white ring-nuit-100",
    alerte: "bg-brique-50 ring-brique-600/20",
    ok: "bg-vert-50 ring-vert-600/20",
  } as const;

  const content = (
    <div className={`rounded-xl p-4 shadow-sm ring-1 ${tones[tone]}`}>
      <p className="text-sm text-nuit-600">{title}</p>
      <p className="mt-1 text-2xl font-bold text-nuit-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-nuit-400">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{content}</Link> : content;
}

export function StatusPill({ label, tone = "neutre" }: { label: string; tone?: "neutre" | "ok" | "alerte" | "attente" }) {
  const tones = {
    neutre: "bg-nuit-100 text-nuit-700",
    ok: "bg-vert-50 text-vert-700",
    alerte: "bg-brique-50 text-brique-600",
    attente: "bg-ambre-50 text-ambre-600",
  } as const;
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {label}
    </span>
  );
}

export const inputClass =
  "w-full rounded-lg bg-white px-3 py-2 text-sm text-nuit-900 ring-1 ring-nuit-200 focus:ring-2 focus:ring-ambre-400";
export const buttonClass =
  "rounded-lg bg-nuit-900 px-3 py-2 text-sm font-semibold text-white hover:bg-nuit-800";
export const buttonLightClass =
  "rounded-lg bg-white px-3 py-2 text-sm font-semibold text-nuit-900 ring-1 ring-nuit-200 hover:bg-nuit-50";
