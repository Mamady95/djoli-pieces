/**
 * Destination du visiteur, conservée dans un cookie.
 *
 * Elle conditionne le catalogue entier : les fournisseurs disponibles, les
 * prix, les délais. Elle est donc lue avant toute requête de catalogue.
 */

import { cookies } from "next/headers";
import { DESTINATION_COOKIE, destinationFor, type Destination } from "./destinations";

export async function currentDestination(): Promise<Destination> {
  const store = await cookies();
  return destinationFor(store.get(DESTINATION_COOKIE)?.value);
}
