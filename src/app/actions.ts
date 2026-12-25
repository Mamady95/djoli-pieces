"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { addToCart, removeItem, updateQuantity } from "@/lib/cart";
import { DESTINATION_COOKIE, destinationFor } from "@/lib/destinations";
import { createOrderFromCart } from "@/lib/orders";
import { currentDestination } from "@/lib/session";

/** Change le pays de livraison : tout le catalogue en dépend. */
export async function setDestination(formData: FormData) {
  const country = String(formData.get("country") ?? "");
  const destination = destinationFor(country);
  const store = await cookies();
  store.set(DESTINATION_COOKIE, destination.country, {
    maxAge: 60 * 60 * 24 * 365,
    httpOnly: false,
    sameSite: "lax",
    path: "/",
  });
  revalidatePath("/", "layout");
}

/** Ajout au panier depuis la fiche pièce. */
export async function addToCartAction(formData: FormData) {
  const offerId = String(formData.get("offerId") ?? "");
  const quantity = Math.max(
    1,
    Number.parseInt(String(formData.get("quantity") ?? "1"), 10) || 1,
  );
  const slug = String(formData.get("slug") ?? "");

  const destination = await currentDestination();
  const result = await addToCart(destination, offerId, quantity);

  if (!result.ok) {
    redirect(`/piece/${slug}?erreur=${encodeURIComponent(result.message)}`);
  }
  redirect("/panier");
}

export async function updateQuantityAction(formData: FormData) {
  const itemId = String(formData.get("itemId") ?? "");
  const quantity = Number.parseInt(String(formData.get("quantity") ?? "1"), 10) || 0;
  await updateQuantity(itemId, quantity);
  revalidatePath("/panier");
}

export async function removeItemAction(formData: FormData) {
  await removeItem(String(formData.get("itemId") ?? ""));
  revalidatePath("/panier");
}

/** Validation de la commande. Phase 1 : sans paiement en ligne. */
export async function placeOrderAction(formData: FormData) {
  const destination = await currentDestination();
  const result = await createOrderFromCart(destination, {
    fullName: String(formData.get("fullName") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
    city: String(formData.get("city") ?? "").trim(),
    line1: String(formData.get("line1") ?? "").trim(),
    line2: String(formData.get("line2") ?? "").trim() || undefined,
    instructions: String(formData.get("instructions") ?? "").trim() || undefined,
    email: String(formData.get("email") ?? "").trim() || undefined,
  });

  if (result.ok) {
    redirect(`/commande/${result.number}`);
  } else {
    redirect(`/commande?erreur=${encodeURIComponent(result.message)}`);
  }
}
