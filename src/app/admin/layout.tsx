import { BackOfficeShell } from "@/components/back-office";
import { requireRole } from "@/lib/auth";
import { logoutAction } from "./actions";

const NAV = [
  { href: "/admin", label: "Tableau de bord" },
  { href: "/admin/commandes", label: "Commandes" },
  { href: "/admin/fournisseurs", label: "Fournisseurs" },
  { href: "/admin/catalogue", label: "Catalogue" },
  { href: "/admin/reglages", label: "Réglages" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("ADMIN");
  return (
    <BackOfficeShell user={user} nav={NAV} title="Administration Djoli" logout={logoutAction}>
      {children}
    </BackOfficeShell>
  );
}
