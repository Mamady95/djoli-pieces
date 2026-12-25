# Djoli Pièces — Cahier des charges

**Version** : 0.1 (brouillon de cadrage)
**Date** : 25 décembre 2026
**Statut** : à valider — les points marqués `⚠️ À DÉCIDER` bloquent le développement

---

## 1. Le projet en une phrase

Djoli Pièces est un **portail de vente de pièces détachées pour véhicules** : le client cherche et paie sa pièce sur Djoli Pièces, mais c'est le fournisseur (boutique partenaire, grossiste dropshipping ou vendeur inscrit) qui confirme la commande, expédie et livre. Djoli ne détient aucun stock et se rémunère sur la marge appliquée au prix fournisseur.

### 1.1 Ce que Djoli fait

- Agrège dans un seul catalogue les pièces de plusieurs fournisseurs hétérogènes
- Permet de trouver la bonne pièce (par référence OEM ou par véhicule : marque / modèle / année / motorisation)
- Encaisse le paiement du client (Mobile Money, carte)
- Transmet la commande au bon fournisseur et suit son exécution jusqu'à la livraison
- Gère le service client de premier niveau et les litiges

### 1.2 Ce que Djoli ne fait pas

- Pas de stock, pas d'entrepôt, pas de logistique propre
- Pas d'expédition : c'est le fournisseur qui expédie, sous sa marque ou en marque blanche
- Pas de garantie constructeur : elle reste portée par le fournisseur

---

## 2. Décisions validées

| Sujet | Décision |
|---|---|
| Flux d'achat | **Djoli encaisse puis transmet** la commande au fournisseur (dropshipping classique) |
| Sources du catalogue | API dropshipping (CJdropshipping, AliExpress) **+** fournisseurs qui s'inscrivent eux-mêmes **+** boutiques Shopify connectées |
| Base technique | **Next.js + Prisma sur mesure** (on repart du repo actuel) |
| Marché & paiement | **Guinée** (Mobile Money, GNF) **+** carte bancaire (Stripe/PayPal) |
| Langue | Français (interface et données) |

---

## 3. Les acteurs

| Acteur | Rôle | Accès |
|---|---|---|
| **Acheteur** | Particulier ou garage qui cherche et achète une pièce | Site public + espace « Mes commandes » |
| **Fournisseur / Vendeur** | Grossiste, importateur, garage ou boutique qui publie ses pièces et exécute les commandes | Back-office vendeur |
| **Administrateur Djoli** | Valide les fournisseurs, règle les marges, arbitre les litiges, supervise les commandes | Back-office admin |
| **Connecteur automatique** | Robot qui synchronise un catalogue externe (CJ, Shopify) et transmet les commandes | Pas d'interface, tâches planifiées |

---

## 4. Parcours principal (le cœur du système)

```
1. L'acheteur cherche  →  par référence OEM, par véhicule, ou par catégorie
2. Il compare          →  plusieurs fournisseurs peuvent vendre la même pièce
3. Il ajoute au panier →  le panier peut contenir des pièces de plusieurs fournisseurs
4. Il paie sur Djoli   →  Mobile Money ou carte
5. Djoli découpe       →  1 commande client = N sous-commandes, une par fournisseur
6. Djoli transmet      →  via API (CJ/Shopify) ou notification (vendeur manuel)
7. Le fournisseur      →  confirme, prépare, expédie, fournit un numéro de suivi
   confirme et livre
8. Djoli suit          →  remonte le statut et le suivi dans l'espace client
9. Livraison           →  le fournisseur ou son transporteur livre l'acheteur
10. Djoli reverse      →  paiement du fournisseur, Djoli garde sa marge
```

### 4.1 Le point critique : l'argent est encaissé avant la confirmation

C'est **le risque numéro un** de ce modèle. Djoli prend l'argent à l'étape 4, mais le fournisseur ne confirme qu'à l'étape 7. Entre les deux, trois scénarios à traiter obligatoirement :

- **Rupture de stock** → proposer une pièce équivalente, ou rembourser sous X heures
- **Prix obsolète** (le fournisseur a augmenté son prix) → Djoli absorbe la différence ou annule et rembourse
- **Fournisseur silencieux** (pas de réponse sous 48 h) → annulation automatique et remboursement

Ces trois cas doivent exister dans le code dès la V1, pas « plus tard ». Sans eux, chaque incident devient un litige manuel.

---

## 5. Le catalogue : trouver la bonne pièce

Une pièce auto ne se vend pas comme un t-shirt. L'acheteur doit être **certain** que la pièce va sur son véhicule. Le modèle de données doit donc porter la compatibilité.

### 5.1 Trois façons de chercher

1. **Par référence** — l'acheteur connaît la référence OEM ou équipementier (ex. `0 986 494 039`). Recherche exacte, avec gestion des équivalences entre marques.
2. **Par véhicule** — marque → modèle → année → motorisation, puis navigation par catégorie de pièce. C'est le parcours principal pour un particulier.
3. **Par catégorie / recherche libre** — freinage, filtration, embrayage, carrosserie…

### 5.2 Hiérarchie du catalogue

- **Catégorie** (arborescente) : Moteur > Distribution > Courroie de distribution
- **Pièce canonique** (`Product`) : ce qu'on montre à l'acheteur — nom, référence, équipementier, photos, description
- **Offre** (`Offer`) : ce que *un fournisseur donné* propose pour cette pièce — son SKU, son prix d'achat, son stock, son délai. Plusieurs offres pour une même pièce canonique.
- **Compatibilité** (`Fitment`) : les motorisations sur lesquelles la pièce se monte

`⚠️ À DÉCIDER` — **D'où viennent les données de compatibilité véhicule ?** Les fournisseurs dropshipping asiatiques donnent une compatibilité approximative, souvent en texte libre. Trois options :
- (a) Saisie/import manuel d'une base véhicules Guinée (les 30-50 modèles les plus roulés suffisent au départ : Toyota Corolla, Hilux, Peugeot 206/307, Mercedes 190/200, Hyundai Starex…)
- (b) Base de données commerciale (TecDoc) — fiable mais chère et sous licence
- (c) On démarre sans compatibilité structurée, uniquement référence + texte, et on structure plus tard

Ma recommandation : **(a)**, limité aux modèles réellement présents sur le marché guinéen. C'est un travail de saisie, pas de développement, et ça peut démarrer en parallèle du code.

---

## 6. Architecture : le connecteur fournisseur

Les trois sources de catalogue (API dropshipping, vendeur inscrit, Shopify) sont très différentes, mais le reste du système doit les traiter de façon identique. D'où une **interface unique** que chaque source implémente :

```ts
interface SupplierConnector {
  syncCatalog(): Promise<SyncReport>              // importe / met à jour les offres
  getQuote(sku, qty, destination): Promise<Quote> // prix + frais de port + délai, en temps réel
  placeOrder(supplierOrder): Promise<SupplierOrderRef>
  getOrderStatus(ref): Promise<SupplierOrderStatus>
  cancelOrder(ref): Promise<CancelResult>
}
```

| Connecteur | Catalogue | Transmission de la commande | Suivi |
|---|---|---|---|
| `CjDropshippingConnector` | API, synchro planifiée | API | API + webhook |
| `ShopifyConnector` | Admin API / GraphQL | Création de commande via API | Webhooks Shopify |
| `ManualVendorConnector` | Le vendeur publie dans son back-office | Notification (e-mail + WhatsApp + back-office) | Le vendeur saisit le statut et le suivi à la main |
| `AliExpressConnector` | *Phase 3* | *Phase 3* | *Phase 3* |

Le `ManualVendorConnector` est le plus important à faire **en premier** : il ne dépend d'aucune API tierce, il permet de lancer le portail avec des fournisseurs locaux, et il sert de modèle de référence pour les autres.

---

## 7. Prix et marge

Le prix affiché à l'acheteur se calcule, il ne se saisit pas :

```
prix_affiché = (prix_achat_fournisseur
              + frais_de_port_fournisseur
              + droits_de_douane_estimés)
              × taux_de_change
              × (1 + marge)
              → arrondi commercial
```

Paramètres à gérer dans le back-office admin :

- **Marge** : globale, par catégorie, par fournisseur, ou par offre (la plus spécifique l'emporte)
- **Taux de change** : USD/CNY → GNF, saisi manuellement ou via une API de taux, avec un coussin de sécurité (le GNF bouge)
- **Douane** : estimation par catégorie de pièce
- **Arrondi** : les prix en GNF se terminent proprement (ex. au millier le plus proche)

`⚠️ À DÉCIDER` — **Les frais de douane et de transport international sont-ils inclus dans le prix affiché, ou facturés à part à la livraison ?** Inclus = prix plus élevé mais aucune surprise, et c'est ce qui construit la confiance. À part = prix d'appel attractif mais litiges garantis. Je recommande fortement **inclus**.

---

## 8. Paiement

### 8.1 Abstraction

Même logique que les connecteurs fournisseurs : une interface `PaymentProvider` (initier, vérifier, webhook, rembourser), et une implémentation par moyen de paiement. Aucun code métier ne doit connaître Orange Money ou Stripe directement.

### 8.2 Moyens de paiement

| Moyen | Statut | Remarque |
|---|---|---|
| Orange Money Guinée | V1 — prioritaire | Le moyen de paiement dominant |
| MTN MoMo Guinée | V1 | |
| Carte bancaire | V2 | Pour la diaspora qui achète des pièces pour la famille |
| Virement / espèces en agence | À confirmer | Validation manuelle dans le back-office |

`⚠️ À VÉRIFIER (bloquant)` — **L'agrégateur de paiement.** Deux contraintes réelles à lever avant de coder le paiement :

1. **Stripe n'opère pas en Guinée** : un compte Stripe exige une entité dans un pays supporté. Si Djoli est enregistrée en Guinée, il faudra passer par un agrégateur africain pour la carte aussi.
2. **La couverture du GNF** varie selon les agrégateurs. Candidats à comparer : **CinetPay**, **PayDunya**, **Hub2**, **Flutterwave**, **Paystack**. Il faut vérifier pour chacun : GNF supporté, Orange Money GN + MTN GN supportés, documents d'entreprise exigés, commission, délai de reversement.

Je peux faire ce comparatif si tu veux, mais il te faudra de toute façon ouvrir un compte marchand — c'est une démarche administrative, pas technique. **Tant que ce choix n'est pas fait, le développement du paiement reste bloqué**, mais tout le reste (catalogue, recherche, panier, commandes, back-office) peut avancer.

### 8.3 Reversement aux fournisseurs

Djoli encaisse tout, puis reverse au fournisseur son prix d'achat. À prévoir : un solde par fournisseur, un historique des commandes dues, et un reversement manuel validé par l'admin (automatiser plus tard).

---

## 9. Modèle de données (schéma Prisma cible)

```
User                 id, phone (identifiant principal), email?, password?, role, nom, createdAt
                     role ∈ { BUYER, VENDOR, ADMIN }
Address              user, nom, téléphone, ville, quartier, repère, instructions

Supplier             nom, type (CJ | SHOPIFY | MANUAL | ALIEXPRESS), statut, owner (User?),
                     margeParDéfaut, délaiTraitement, contact (tel/WhatsApp/email)
SupplierCredential   supplier, clés API (chiffrées, jamais en clair dans la base)

Category             nom, slug, parent (arborescence)
Brand                équipementier (Bosch, Valeo, Denso…) ou constructeur
Product              référence, référencesÉquivalentes[], nom, description, brand, category, images[]
Offer                product, supplier, sku, prixAchat, devise, stock, délai, fraisPort, actif
                     → le prix de vente est calculé, pas stocké

VehicleMake          Toyota, Peugeot, Mercedes…
VehicleModel         make, nom, années
VehicleEngine        model, motorisation, carburant, cylindrée
Fitment              product ↔ vehicleEngine (compatibilité), source (manuelle | importée)

Cart / CartItem      user?, session, offer, quantité, prixFigé
Order                numéro, user, adresse, total, devise, statut, créée
OrderItem            order, offer, quantité, prixUnitaire, prixAchatUnitaire (marge historisée)
SupplierOrder        order, supplier, statut, référenceFournisseur, transporteur, numéroSuivi,
                     confirméeLe, expédiéeLe, livréeLe
Payment              order, provider, statut, montant, référenceProvider, payload
Refund               payment, montant, motif, statut
Payout               supplier, montant, période, statut

SyncJob              supplier, type, statut, rapport      — traçabilité des synchros
WebhookEvent         source, payload, traité              — idempotence des webhooks
AuditLog             acteur, action, cible                — qui a changé quoi
```

### 9.1 Cycle de vie d'une commande

```
PANIER
  └→ EN_ATTENTE_PAIEMENT ──(échec/expiration)──→ ABANDONNÉE
       └→ PAYÉE
            └→ TRANSMISE (au fournisseur)
                 ├→ CONFIRMÉE ──→ EXPÉDIÉE ──→ LIVRÉE ──→ CLÔTURÉE
                 ├→ REFUSÉE (rupture) ──→ REMBOURSÉE
                 └→ SANS_RÉPONSE (48 h) ──→ ANNULÉE ──→ REMBOURSÉE
```

Chaque sous-commande (`SupplierOrder`) a son propre statut : dans un panier multi-fournisseurs, une partie peut être livrée pendant qu'une autre est remboursée. Le statut de la commande client est déduit de ses sous-commandes.

---

## 10. Écrans à produire

### Public / acheteur
1. Accueil — recherche par véhicule au centre, catégories, réassurance
2. Sélecteur de véhicule (marque → modèle → année → motorisation), mémorisé dans « Mon garage »
3. Résultats de recherche avec filtres (catégorie, équipementier, prix, délai, fournisseur)
4. Fiche pièce — photos, références, compatibilité, offres comparées, délai, bouton d'achat
5. Panier (groupé par fournisseur, avec délai par groupe)
6. Tunnel de commande — adresse, livraison, paiement
7. Confirmation de commande
8. Espace client — mes commandes, suivi par sous-commande, mon garage, mes adresses
9. Connexion / inscription par téléphone + code SMS

### Back-office vendeur
10. Tableau de bord (commandes à traiter en premier)
11. Mes pièces — création, import CSV, stock, prix
12. Commandes reçues — confirmer / refuser / saisir le suivi
13. Mes reversements

### Back-office admin
14. Supervision des commandes (tout le flux, alertes sur les commandes bloquées)
15. Fournisseurs — validation, marges, connecteurs, synchros
16. Catalogue — modération, fusion de doublons, compatibilités
17. Paiements et remboursements
18. Réglages — marge, taux de change, douane, frais de livraison

---

## 11. Découpage en phases

### Phase 1 — Socle et catalogue *(le portail existe, sans paiement en ligne)*
- Refonte du schéma Prisma, base PostgreSQL, authentification téléphone + code SMS
- Catalogue, catégories, pièces, offres, base véhicules initiale
- Recherche par référence et par véhicule, fiche pièce, panier
- Back-office admin minimal + back-office vendeur (`ManualVendorConnector`)
- Commande **sans paiement en ligne** : la commande part au fournisseur, le paiement se règle hors ligne le temps de valider le flux

### Phase 2 — Paiement et exécution *(le portail encaisse)*
- Agrégateur Mobile Money : paiement, webhooks, remboursements
- Cycle complet des sous-commandes, relances automatiques, annulation à 48 h
- Suivi de livraison, notifications SMS/WhatsApp à l'acheteur
- Reversements fournisseurs

### Phase 3 — Connecteurs automatiques *(le catalogue grossit tout seul)*
- `ShopifyConnector` : synchro catalogue + création de commande + webhooks
- `CjDropshippingConnector` : synchro, commande, suivi
- Inscription autonome des vendeurs avec validation admin
- Gestion des prix en temps réel et des taux de change

### Phase 4 — Croissance
- Carte bancaire (diaspora), avis clients, paniers abandonnés
- Recherche par photo de la pièce ou de la plaque, demande de devis pour pièce introuvable
- Statistiques, pièces les plus demandées, application mobile

---

## 12. Exigences transverses

- **Mobile d'abord** : l'écrasante majorité des visites se fera sur téléphone, souvent en 3G. Budget : page produit utilisable sous 3 s en 3G, images compressées et servies en WebP.
- **Téléphone comme identité** : pas d'obligation d'e-mail pour acheter.
- **WhatsApp** : canal de contact attendu sur ce marché, à prévoir sur la fiche produit et le suivi de commande.
- **Sécurité** : clés API fournisseurs chiffrées, webhooks signés et idempotents, journal d'audit sur toute action admin, aucun secret dans le dépôt.
- **Traçabilité** : chaque commande doit pouvoir être reconstituée (qui a payé quoi, à quel prix d'achat, transmise quand, confirmée par qui).

---

## 13. Questions encore ouvertes

| # | Question | Bloque |
|---|---|---|
| 1 | Quel agrégateur de paiement (GNF + Orange Money GN + MTN GN) ? | Phase 2 |
| 2 | Les frais de douane et de transport sont-ils inclus dans le prix affiché ? | Phase 1 (calcul de prix) |
| 3 | D'où viennent les données de compatibilité véhicule ? | Phase 1 (recherche par véhicule) |
| 4 | Les colis sont-ils livrés au domicile de l'acheteur, ou retirés dans un point relais / chez le vendeur ? | Phase 1 (tunnel de commande) |
| 5 | Djoli livre-t-elle toute la Guinée, Conakry seulement, ou au-delà ? | Phase 1 (frais de livraison) |
| 6 | Quelle entité juridique encaisse (société guinéenne, autre pays) ? | Phase 2 (compte marchand) |
| 7 | Y a-t-il déjà des fournisseurs partenaires identifiés, ou faut-il démarrer avec un catalogue CJ/AliExpress ? | Priorité des connecteurs |

Les questions 1 et 6 demandent des démarches administratives : plus tôt elles démarrent, mieux c'est, car elles conditionnent la phase 2 et ne dépendent pas du code.
