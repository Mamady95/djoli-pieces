# Djoli Pièces

Portail international de vente de pièces détachées pour véhicules. L'acheteur
cherche et commande ici ; le fournisseur connecté confirme, expédie et livre.
Djoli ne détient aucun stock.

Le cadrage complet est dans [`docs/cahier-des-charges.md`](docs/cahier-des-charges.md).

## Démarrer

Il faut Node 20 ou plus et un PostgreSQL 14 ou plus accessible.

```bash
npm install
cp .env.example .env
```

Dans `.env`, renseigner deux valeurs :

```ini
DATABASE_URL="postgresql://postgres:motdepasse@localhost:5432/djoli_pieces?schema=public"
# clé de chiffrement des identifiants fournisseurs (32 octets en base64)
SUPPLIER_CREDENTIALS_KEY="…"
```

La clé se génère avec `openssl rand -base64 32` (ou, sans openssl,
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
Elle chiffre les clés d'API des fournisseurs : sans elle, l'application démarre
mais refuse d'enregistrer un identifiant.

```bash
npm run db:migrate            # crée le schéma
npm run db:seed               # fournisseurs, catalogue et véhicules de départ
npm run dev                   # http://localhost:3000
```

Le back-office est sur `/connexion` (comptes de démonstration plus bas).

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

## Mode simulation

Le connecteur CJdropshipping sait parler à un **faux serveur** qui répond
exactement comme l'API réelle : mêmes chemins, même enveloppe
`{ code, result, message, data }`, prix en dollars sous forme de chaîne,
commandes créées impayées. Il permet d'éprouver tout le flux — import du
catalogue, stocks qui bougent, calcul du fret, passage de commande, suivi —
sans compte CJ ni clé d'API.

Le seed l'active pour CJdropshipping. L'interrupteur est sur la fiche du
fournisseur, dans `/admin/fournisseurs`.

Les données produites sont fausses, et le portail le dit partout : bandeau en
haut des pages publiques, pastille dans la liste des fournisseurs, mention dans
chaque message de synchronisation. Pour passer en réel : saisir l'e-mail et la
clé d'API CJ sur la fiche du fournisseur (ils sont chiffrés avant
enregistrement), puis décocher « Mode simulation ». Aucune autre ligne de code
ne change — seul le `fetch` du client HTTP est remplacé.

Le simulateur vit dans `src/lib/suppliers/cj/simulator.ts` ; les tests de
`src/lib/suppliers/cj/cj.test.ts` parcourent le connecteur de bout en bout
contre lui.

## État d'avancement

Phase 1 en cours : catalogue multi-fournisseurs, recherche par référence et par
véhicule, panier avec vérification de stock, commande transmise **sans paiement
en ligne**. Le paiement (Lengo Pay, puis carte) arrive en phase 3 et s'insère
derrière l'interface `PaymentProvider` sans toucher au reste du flux.

Les back-offices administrateur et vendeur sont en place ; le règlement des
commandes y est enregistré à la main (`provider: MANUAL`) en attendant Lengo
Pay. Le connecteur CJdropshipping est branché et éprouvé de bout en bout contre
un simulateur : il ne lui manque que la clé d'API du compte pour passer en
réel.
