import { describe, expect, it } from "vitest";
import { ORDER_STATUS_LABELS, STATUS_LABELS, deriveOrderStatus } from "./fulfilment";

describe("deriveOrderStatus", () => {
  it("passe en traitement dès qu'un fournisseur a reçu la commande", () => {
    expect(deriveOrderStatus("AWAITING_PAYMENT", ["SENT", "PENDING"])).toBe("PROCESSING");
    expect(deriveOrderStatus("PAID", ["CONFIRMED"])).toBe("PROCESSING");
  });

  it("n'annonce « expédiée » que si tous les colis sont partis", () => {
    // Deux fournisseurs, un seul colis parti : le client attend encore.
    expect(deriveOrderStatus("PROCESSING", ["SHIPPED", "CONFIRMED"])).toBe("PARTIALLY_SHIPPED");
    expect(deriveOrderStatus("PROCESSING", ["SHIPPED", "DELIVERED"])).toBe("SHIPPED");
  });

  it("ne déclare livrée qu'une commande entièrement livrée", () => {
    expect(deriveOrderStatus("SHIPPED", ["DELIVERED", "DELIVERED"])).toBe("DELIVERED");
    expect(deriveOrderStatus("SHIPPED", ["DELIVERED", "SHIPPED"])).toBe("SHIPPED");
  });

  it("annule la commande quand aucun fournisseur ne peut servir", () => {
    expect(deriveOrderStatus("PROCESSING", ["REJECTED", "NO_RESPONSE"])).toBe("CANCELLED");
  });

  it("laisse le statut inchangé tant que rien n'a bougé", () => {
    expect(deriveOrderStatus("AWAITING_PAYMENT", ["PENDING"])).toBe("AWAITING_PAYMENT");
    expect(deriveOrderStatus("AWAITING_PAYMENT", [])).toBe("AWAITING_PAYMENT");
  });

  it("ne régresse pas une commande déjà livrée partiellement annulée", () => {
    // Un fournisseur a livré, l'autre a été annulé : ce n'est pas une
    // commande annulée, le client a bien reçu une pièce.
    expect(deriveOrderStatus("PARTIALLY_SHIPPED", ["DELIVERED", "CANCELLED"])).toBe(
      "PARTIALLY_SHIPPED",
    );
  });
});

describe("libellés", () => {
  it("traduit chaque statut affiché", () => {
    for (const label of Object.values(STATUS_LABELS)) expect(label).not.toMatch(/[A-Z]{3,}/);
    for (const label of Object.values(ORDER_STATUS_LABELS)) expect(label).not.toMatch(/_/);
  });
});
