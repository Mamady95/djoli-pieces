import { setDestination } from "@/app/actions";
import { DESTINATIONS, type Destination } from "@/lib/destinations";

/**
 * Sélecteur de pays de livraison.
 *
 * Ce n'est pas un réglage de pied de page : un fournisseur qui ne dessert pas
 * le pays du visiteur ne doit pas apparaître, donc le choix doit être visible
 * et modifiable à tout moment.
 */
export function DestinationPicker({ current }: { current: Destination }) {
  return (
    <form action={setDestination} className="flex items-center gap-2">
      <label htmlFor="country" className="sr-only">
        Pays de livraison
      </label>
      <select
        id="country"
        name="country"
        defaultValue={current.country}
        className="rounded-lg bg-nuit-800 px-3 py-2 text-sm text-white ring-1 ring-nuit-600 focus:ring-2 focus:ring-ambre-400"
      >
        {DESTINATIONS.map((destination) => (
          <option key={destination.country} value={destination.country}>
            {destination.flag} Livrer en {destination.name} ({destination.currency})
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="rounded-lg bg-nuit-700 px-3 py-2 text-sm font-medium text-white hover:bg-nuit-600"
      >
        Changer
      </button>
    </form>
  );
}
