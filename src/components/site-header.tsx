import Link from "next/link";
import { DestinationPicker } from "./destination-picker";
import { SimulationBanner } from "./simulation-banner";
import type { Destination } from "@/lib/destinations";

export function SiteHeader({ destination }: { destination: Destination }) {
  return (
    <header className="bg-nuit-900 text-white">
      <SimulationBanner />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ambre-400 font-bold text-nuit-900">
            DP
          </span>
          <span className="text-lg font-semibold">
            Djoli<span className="text-ambre-400">Pièces</span>
          </span>
        </Link>

        <nav className="order-3 flex w-full gap-4 text-sm text-nuit-200 sm:order-none sm:w-auto">
          <Link href="/recherche" className="hover:text-white">
            Catalogue
          </Link>
          <Link href="/recherche?vehicule=1" className="hover:text-white">
            Par véhicule
          </Link>
          <Link href="/panier" className="hover:text-white">
            Panier
          </Link>
        </nav>

        <DestinationPicker current={destination} />
      </div>
    </header>
  );
}
