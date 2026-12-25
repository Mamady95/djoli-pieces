/**
 * Destinations ouvertes.
 *
 * Le pays de destination est choisi AVANT l'affichage du catalogue : un
 * fournisseur qui ne livre pas ce pays ne doit pas apparaître. C'est la règle
 * structurante du passage à l'international (cahier des charges § 4).
 *
 * Le marché de lancement est l'Afrique ; l'Europe et l'Amérique s'ajouteront
 * ici le jour où un fournisseur les dessert.
 */

export type Destination = {
  country: string; // ISO 3166-1 alpha-2
  name: string;
  currency: string;
  flag: string;
};

export const DESTINATIONS: Destination[] = [
  { country: "GN", name: "Guinée", currency: "GNF", flag: "🇬🇳" },
  { country: "CI", name: "Côte d'Ivoire", currency: "XOF", flag: "🇨🇮" },
  { country: "SN", name: "Sénégal", currency: "XOF", flag: "🇸🇳" },
  { country: "ML", name: "Mali", currency: "XOF", flag: "🇲🇱" },
];

export const DEFAULT_DESTINATION = DESTINATIONS[0];

export const DESTINATION_COOKIE = "djoli_destination";

export function destinationFor(country: string | undefined): Destination {
  if (!country) return DEFAULT_DESTINATION;
  return (
    DESTINATIONS.find((d) => d.country === country.toUpperCase()) ?? DEFAULT_DESTINATION
  );
}
