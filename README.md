# Djoli Pièces

Portail international de vente de pièces détachées pour véhicules. L'acheteur
cherche et commande ici ; le fournisseur connecté confirme, expédie et livre.
Djoli ne détient aucun stock.

Le cadrage complet est dans [`docs/cahier-des-charges.md`](docs/cahier-des-charges.md).

## Démarrer

```bash
npm install
cp .env.example .env          # renseigner au moins DATABASE_URL
npm run db:migrate            # crée le schéma
npm run db:seed               # fournisseurs, catalogue et véhicules de départ
npm run dev
```

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm test` | tests unitaires (prix, monnaie, connecteurs) |
| `npm run typecheck` | vérification TypeScript |
| `npm run db:migrate` | migration Prisma |
| `npm run db:seed` | jeu de données de départ |
| `npm run db:studio` | explorateur de base |

## Comment c'est construit

**Une interface, plusieurs fournisseurs.** Chaque source de pièces implémente
`SupplierConnector` (`src/lib/suppliers/types.ts`) : catalogue, stock, prix en
temps réel, commande, suivi. Le reste du portail ignore à qui il parle.
Ajouter un fournisseur, c'est écrire une implémentation et l'enregistrer dans
`registry.ts`.

| Connecteur | État |
|---|---|
| `ManualVendorConnector` | vendeur sans API : notification, confirmation à la main |
| `CjConnector` | CJdropshipping — catalogue, stock, fret, commande |
| Inter Cars, Turn 14, Shopify, AliExpress | phases suivantes |

**Les prix ne sont pas stockés, ils sont calculés** (`src/lib/pricing.ts`) :

```
prix = (achat + port + douane) × change × (1 + marge) → arrondi commercial
```

Port et douane sont inclus dans le prix affiché : rien n'est réclamé à la
livraison. La douane ne s'applique qu'aux pièces importées — un vendeur qui
livre son propre pays n'en porte pas.

**La destination commande tout.** Le pays du visiteur filtre les fournisseurs,
donc le catalogue, les prix et les délais. Un distributeur qui ne dessert pas
ce pays n'apparaît pas.

**Les montants sont des entiers** en unité mineure de leur devise. Le franc
guinéen et le franc CFA n'ont pas de décimales.

## État d'avancement

Phase 1 en cours : catalogue multi-fournisseurs, recherche par référence et par
véhicule, panier avec vérification de stock, commande transmise **sans paiement
en ligne**. Le paiement (Lengo Pay, puis carte) arrive en phase 3 et s'insère
derrière l'interface `PaymentProvider` sans toucher au reste du flux.
