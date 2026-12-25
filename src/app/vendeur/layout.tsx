import { BackOfficeShell } from "@/components/back-office";
import { requireRole } from "@/lib/auth";
import { logoutAction } from "./actions";

const NAV = [
  { href: "/vendeur", label: "Commandes" },
  { href: "/vendeur/pieces", label: "Mes pièces" },
];

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("VENDOR");
  return (
    <BackOfficeShell user={user} nav={NAV} title="Espace vendeur" logout={logoutAction}>
      {children}
    </BackOfficeShell>
  );
}
