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

## Back-office

Deux espaces, derrière `/connexion` (session en base, révocable ; aucun accès
pour un compte acheteur) :

- **`/admin`** — tableau de bord (commandes à transmettre, sous-commandes
  muettes depuis plus de 48 h, stocks périmés, fournisseurs sans clé d'API),
  commandes et transmission aux fournisseurs, fiche fournisseur (identifiants
  d'API chiffrés, marge, zones desservies, quotas de synchronisation, lancement
  d'une synchro), catalogue avec fraîcheur des stocks, réglages (taux de change,
  douane, marges).
- **`/vendeur`** — commandes reçues à confirmer, refuser (motif obligatoire,
  transmis au client), expédier avec numéro de suivi, puis marquer livrées ;
  gestion des pièces (prix, stock, mise en vente). Un vendeur ne voit que ses
  propres fournisseurs, et l'adresse de livraison ne lui est montrée qu'une fois
  la commande confirmée.

Comptes créés par le seed, **à changer avant toute mise en ligne** (ou définis
via `SEED_ADMIN_PASSWORD` / `SEED_VENDOR_PASSWORD`) :
`admin@djolipieces.com` / `djoli-admin` et `madina@djolipieces.com` /
`djoli-vendeur`.

## État d'avancement

Phase 1 en cours : catalogue multi-fournisseurs, recherche par référence et par
véhicule, panier avec vérification de stock, commande transmise **sans paiement
en ligne**. Le paiement (Lengo Pay, puis carte) arrive en phase 3 et s'insère
derrière l'interface `PaymentProvider` sans toucher au reste du flux.

Les back-offices administrateur et vendeur sont en place ; le règlement des
commandes y est enregistré à la main (`provider: MANUAL`) en attendant Lengo
Pay. Prochaine étape : brancher la vraie API CJdropshipping (il faut l'e-mail
et la clé d'API du compte CJ, à saisir dans la fiche fournisseur).
