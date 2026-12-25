import { prisma } from "@/lib/db";

/**
 * Bandeau d'avertissement quand un fournisseur tourne en simulation.
 *
 * Une pièce simulée ne doit jamais pouvoir passer pour une vraie aux yeux
 * d'un visiteur : tant qu'un fournisseur répond par un faux serveur, le
 * portail le dit sur toutes ses pages.
 */
export async function SimulationBanner() {
  const simules = await prisma.supplier.count({ where: { simulationMode: true } });
  if (simules === 0) return null;

  return (
    <p className="bg-ambre-400 px-4 py-2 text-center text-sm font-medium text-nuit-900">
      Démonstration : {simules === 1 ? "un fournisseur est" : `${simules} fournisseurs sont`} en
      mode simulation. Leurs pièces, leurs stocks et leurs délais sont inventés.
    </p>
  );
}
