# Djoli Pièces — Cahier des charges

**Version** : 0.3
**Date** : 25 décembre 2026
**Statut** : à valider — les points marqués `⚠️` restent à trancher

---

## 1. Le projet en une phrase

Djoli Pièces est un **portail international de vente de pièces détachées pour véhicules**. Le client cherche et paie sa pièce sur Djoli Pièces ; c'est le fournisseur connecté (grossiste spécialisé, distributeur, plateforme de dropshipping ou boutique partenaire) qui confirme, expédie et livre. Djoli ne détient aucun stock : **nous sommes une interface**, branchée par API sur les applications de vente des fournisseurs.

**Marchés visés** : Afrique, Europe, Amérique.

### 1.1 Ce que Djoli fait
- Agrège dans un seul catalogue les pièces de plusieurs fournisseurs hétérogènes, par API
- Synchronise les stocks et les prix en continu, comme le fait CJdropshipping (quantité restante visible et remise à jour en permanence)
- Permet de trouver la bonne pièce : référence OEM, VIN, plaque, ou marque → modèle → année → motorisation
- Encaisse le paiement et transmet automatiquement la commande au bon fournisseur
- Suit l'exécution jusqu'à la livraison et assure le service client de premier niveau

### 1.2 Ce que Djoli ne fait pas
- Pas de stock, pas d'entrepôt, pas de logistique propre
- Pas d'expédition : le fournisseur expédie, idéalement en marque blanche
- Pas de garantie constructeur : elle reste portée par le fournisseur

---

## 2. Décisions validées

| Sujet | Décision |
|---|---|
| Flux d'achat | **Djoli encaisse puis transmet** la commande au fournisseur (dropshipping classique) |
| Sources du catalogue | **API de fournisseurs spécialisés auto** en priorité, **+** CJdropshipping / AliExpress, **+** boutiques Shopify, **+** vendeurs qui s'inscrivent |
| Base technique | **Next.js + Prisma sur mesure** (repo actuel) |
| Marchés | **Afrique, Europe, Amérique** — multi-devises, multi-langues |
| Marché de lancement | **Afrique** — l'architecture reste multi-pays dès le départ |
| Port et douane | **Inclus dans le prix affiché** — aucune surprise à la livraison |
| Catalogue de départ | **CJdropshipping** (compte déjà actif), en attendant les comptes revendeur spécialisés |
| Paiement | **Lengo Pay** prévu, **implémentation reportée** à une phase ultérieure |
| Stock | Quantité restante affichée et **synchronisée en continu**, modèle CJdropshipping |

---

## 3. Le système existant, vérifié

Je n'ai pas accès aux conversations précédentes, mais les connecteurs sont branchés sur cette session, donc j'ai inspecté le système lui-même.

**Boutique Shopify « Mak Market »** (`makedition.myshopify.com`) — plan Basic, devise GNF, Guinée.
Le catalogue contient des produits importés de CJdropshipping : SKU préfixés `CJ…`, étiquettes `cj` et `europe-amerique`, catégories en français (Mode, Maison, Beauté, Sport et bien-être, High-tech, Animaux), prix en GNF, **quantités de stock synchronisées depuis les entrepôts CJ** (`inventoryPolicy: DENY`, donc vente bloquée à zéro). Tous les produits sont en brouillon.

**n8n — « Agent Ventes global (MAK Edition) »** (publié, actif).
L'architecture est exactement le bon schéma : une **porte d'entrée par plateforme** (un déclencheur webhook + un nœud « Normaliser » qui remet l'événement au format commun), puis un **cœur unique** qui écrit dans Google Sheets, envoie le mail de remerciement et pousse l'alerte Telegram. Deux portes aujourd'hui : Shopify et Chariow. La note du workflow dit comment en ajouter une : nouveau déclencheur + nouveau normaliseur, et rien d'autre à changer.

**Ce que j'en retiens pour Djoli Pièces** : ce motif « porte d'entrée + normaliseur + cœur commun » est précisément ce qu'il faut pour brancher N fournisseurs hétérogènes. Je le reprends tel quel côté code, sous le nom de `SupplierConnector` (§ 6). Et les briques n8n existantes (alerte Telegram, journal Google Sheets, mail transactionnel) sont réutilisables pour les commandes Djoli sans rien redévelopper.

---

## 4. La conséquence majeure du passage à l'international

Un portail mondial n'est pas un portail guinéen avec plus de devises. **Un distributeur américain n'expédie pas à Conakry à un prix acceptable, et un grossiste polonais n'expédie pas à Atlanta.** Le catalogue n'est donc pas le même selon l'endroit d'où regarde le visiteur.

D'où une règle structurante, à mettre dans le code dès le premier jour :

> Chaque fournisseur déclare ses **zones de livraison**. Le pays de destination du visiteur est choisi (ou déduit) **avant l'affichage du catalogue**, et toute recherche est filtrée sur les fournisseurs capables de livrer ce pays.

Conséquences concrètes :
- Le sélecteur de pays est un élément de navigation principal, pas un réglage caché dans le pied de page
- Une même pièce peut avoir trois offres différentes selon la destination (prix, délai, fournisseur)
- Les devises d'affichage suivent la destination : GNF / XOF, EUR, USD
- Les frais de port et les droits de douane dépendent du couple (fournisseur, destination)
- Les langues : français et anglais au minimum

`⚠️ À DÉCIDER` — **Par quel marché on lance ?** Tout ouvrir d'un coup, c'est multiplier les problèmes (comptes fournisseurs, fiscalité, logistique) avant d'avoir une seule vente. Je recommande d'ouvrir **un marché à la fois** — celui où tu as déjà un compte fournisseur et un moyen d'encaisser — l'architecture étant multi-pays dès le départ.

---

## 5. Parcours principal

```
1. Le visiteur choisit sa destination  →  filtre les fournisseurs disponibles
2. Il cherche sa pièce                 →  référence OEM, VIN, plaque, ou véhicule
3. Il compare les offres               →  prix, délai, fournisseur, stock restant
4. Il ajoute au panier                 →  vérification du stock en temps réel
5. Il paie sur Djoli                   →  (phase ultérieure : Lengo Pay + carte)
6. Djoli découpe la commande           →  1 commande client = N sous-commandes
7. Djoli transmet par API              →  au fournisseur de chaque sous-commande
8. Le fournisseur confirme et expédie  →  numéro de suivi remonté par API/webhook
9. Djoli suit et notifie               →  statut par sous-commande, alertes client
10. Livraison, puis reversement        →  Djoli garde sa marge
```

### 5.1 Le point critique : l'argent est encaissé avant la confirmation

C'est **le risque structurel du modèle**. Djoli prend l'argent à l'étape 5, le fournisseur ne confirme qu'à l'étape 8. Trois scénarios à coder obligatoirement, pas « plus tard » :

- **Rupture de stock** → proposer une pièce équivalente, ou rembourser sous X heures
- **Prix obsolète** (le fournisseur a augmenté son prix) → Djoli absorbe l'écart, ou annule et rembourse
- **Fournisseur silencieux** (pas de réponse sous 48 h) → annulation et remboursement automatiques

Sans ces trois cas, chaque incident devient un litige traité à la main.

---

## 6. Architecture : le connecteur fournisseur

Le même motif que la « porte d'entrée + normaliseur » du workflow n8n existant, transposé en code. Chaque source implémente une interface unique ; le reste du système ignore à qui il parle :

```ts
interface SupplierConnector {
  syncCatalog(): Promise<SyncReport>                 // import / mise à jour des offres
  syncStock(skus?: string[]): Promise<StockReport>   // synchro fréquente des quantités
  getQuote(sku, qty, destination): Promise<Quote>    // prix + port + délai, en temps réel
  placeOrder(supplierOrder): Promise<SupplierOrderRef>
  getOrderStatus(ref): Promise<SupplierOrderStatus>
  cancelOrder(ref): Promise<CancelResult>
  shippingZones(): Country[]                         // où ce fournisseur livre
}
```

### 6.1 Fournisseurs candidats

Tout ce qui suit est **à confirmer directement auprès de chaque fournisseur** : les pages publiques sont surtout du marketing, et les conditions d'accès changent.

| Fournisseur | Zone | Intérêt | Ce qui est connu |
|---|---|---|---|
| **CJdropshipping** | Monde | Déjà utilisé et maîtrisé | API, stock temps réel, marque blanche. Catalogue auto limité (accessoires plus que pièces techniques) |
| **Turn 14 Distribution** | USA | Le plus cité pour l'auto | API avec Client ID / Secret, dropship direct depuis le fabricant. **Compte revendeur obligatoire.** Catalogue complet à ne tirer qu'**une fois par 24 h** (limites de débit) |
| **Keystone Automotive (LKQ)** | USA | Très gros catalogue | Intégrations API existantes via middleware |
| **Meyer Distributing, Parts Unlimited, Wheel Pros / ATD** | USA | Compléments | API ou flux, selon le compte |
| **Inter Cars** | Europe (Pologne) | Le plus intéressant pour l'Europe | API prix + stock par dépôt, commande, données financières ; **identifiant TecDoc dans le fichier produit** ; accès ouvert par un commercial. **Limite connue : le stock affiché est plafonné à 10** |
| **Auto Partner** | Europe | Alternative Inter Cars | CustomerAPI, synchro quantités et prix nets planifiée |
| **AliExpress** | Monde | Volume, prix bas | API dropshipping, qualité et délais hétérogènes |
| **Boutiques Shopify** | Variable | Partenaires et ta propre boutique | Admin API + webhooks |
| **Vendeurs inscrits** | Local | Garages, importateurs | Pas d'API : back-office vendeur |

### 6.2 Les données de compatibilité véhicule

Vendre une pièce auto, c'est garantir qu'elle va sur le véhicule. Deux sources de référence :

- **TecDoc / TecAlliance** (Europe) : la référence du secteur. C'est un **catalogue**, pas une source de stock ou de prix — il se combine avec les fournisseurs. Accessible par Web Service API ou paquet de données, sous licence payante. Inter Cars fournit déjà l'identifiant TecDoc dans son fichier produit, ce qui permet de raccorder les deux.
- **ACES / PIES** (Amérique du Nord) : les standards équivalents, utilisés par les distributeurs américains.

`⚠️ À DÉCIDER` — **Licence TecDoc dès le départ, ou compatibilité approximative ?** Sans données de compatibilité structurées, la recherche par véhicule ne peut pas être fiable, et c'est le parcours principal d'un particulier. Trois options : licence TecDoc (fiable, coûteuse), données de compatibilité des fournisseurs eux-mêmes (gratuites, inégales), ou démarrage en recherche par référence uniquement.

### 6.3 Construire les connecteurs ou passer par un middleware

Des plateformes comme **Spark Shipping** ou **Flxpoint** ont déjà les connecteurs vers Turn 14, Keystone, Meyer et consorts. Les utiliser évite de réécrire chaque intégration, au prix d'un abonnement et d'une dépendance.

Ma recommandation : **écrire nos propres connecteurs** — c'est le cœur de métier de Djoli et ça reste maîtrisable avec l'interface ci-dessus — mais garder le middleware en recours pour un fournisseur dont l'API serait trop pénible.

### 6.4 Le vrai goulot d'étranglement : les comptes revendeur

Presque tous les distributeurs spécialisés exigent une **candidature revendeur** avec documents d'entreprise, et certains imposent une boutique en ligne active depuis un an. **Ce n'est pas du développement, c'est de l'administratif — et ça conditionne tout le reste.** Les candidatures devraient partir maintenant, en parallèle du code.

En attendant, deux sources sont immédiatement exploitables : **CJdropshipping** (compte déjà actif) et les **vendeurs inscrits** (aucune API tierce requise).

---

## 7. Synchronisation des stocks et des prix

L'exigence : la quantité restante est affichée et **se met à jour en permanence**, comme avec CJdropshipping. Quatre mécanismes combinés :

1. **Synchro complète planifiée** — catalogue entier, selon les limites de chaque API (Turn 14 : une fois par 24 h maximum)
2. **Synchro différentielle fréquente** — quantités et prix uniquement, sur les références actives ou vues récemment
3. **Webhooks** quand le fournisseur en propose (Shopify, CJ)
4. **Vérification à la volée** — un appel `getQuote` au moment de l'ajout au panier **et** au moment du paiement. C'est la seule garantie réelle : une synchro planifiée est toujours en retard sur la réalité.

Règles d'affichage :
- Stock plafonné par le fournisseur (Inter Cars : 10) → afficher « 10+ », jamais un chiffre faux
- Stock faible → afficher la quantité exacte, c'est ce qui déclenche l'achat
- Référence non synchronisée depuis plus de X heures → marquée « disponibilité à confirmer », pas « en stock »
- Chaque synchro est journalisée (`SyncJob`) : quota consommé, références modifiées, erreurs

---

## 8. Prix et marge

```
prix_affiché = (prix_achat + port_fournisseur + douane_estimée)
              × taux_de_change
              × (1 + marge)
              → arrondi commercial
```

Réglages du back-office : marge (globale / par catégorie / par fournisseur / par offre, la plus spécifique l'emporte), taux de change avec coussin de sécurité, estimation douanière par catégorie et par destination, règle d'arrondi par devise.

`⚠️ À DÉCIDER` — **Port et douane inclus dans le prix affiché, ou facturés à part ?** Inclus = prix plus élevé, aucune surprise, confiance. À part = prix d'appel attractif, litiges garantis. Je recommande fortement **inclus**, surtout pour les livraisons intercontinentales où la douane peut dépasser le prix de la pièce.

---

## 9. Paiement *(phase ultérieure)*

Implémentation reportée, mais l'abstraction est posée dès maintenant : une interface `PaymentProvider` (initier, vérifier, webhook, rembourser), une implémentation par prestataire, et aucun code métier qui connaisse Lengo Pay ou Stripe directement.

**Lengo Pay** — agrégateur guinéen lancé fin 2024, basé à Conakry. Partenaires annoncés en Guinée : Orange Money, MTN, PayCard, Soutra Money, Kulu. Il propose une API marchand, un bac à sable (`sandbox.lengopay.com`) et des extensions prêtes à l'emploi (WooCommerce, Shopify, PrestaShop, Magento, OpenCart). Un paquet Flutter publié documente deux flux : v1 par URL de paiement, v2 en encaissement direct (Orange Money Guinée, MTN MoMo Guinée). La documentation officielle est à vérifier sur leur portail développeurs.

**Pour l'Europe et l'Amérique**, Lengo Pay ne couvrira pas la carte bancaire locale dans de bonnes conditions. Il faudra un second prestataire (Stripe, Checkout.com, PayPal) — d'où l'abstraction. À noter : **Stripe n'opère pas en Guinée**, un compte exige une entité dans un pays supporté.

`⚠️ À VÉRIFIER` — Devises supportées par Lengo Pay (GNF, XOF, EUR, USD ?), commissions, délais de reversement, documents exigés.

---

## 10. Obligations liées à l'encaissement

Djoli est « une interface », mais **Djoli encaisse** : vis-à-vis de l'acheteur, c'est Djoli le vendeur. Trois points à ne pas découvrir après coup :

- **Union européenne** : TVA à l'importation et guichet IOSS pour les colis de moins de 150 €, **droit de rétractation de 14 jours** quelle que soit la position du fournisseur
- **États-Unis** : *sales tax* selon les États, règles de *nexus*
- **Afrique** : droits de douane et formalités d'importation variables selon les pays

Ce ne sont pas des sujets de développement, mais ils déterminent la politique de retour, donc le tunnel de commande et les CGV.

---

## 11. Modèle de données (schéma Prisma cible)

```
User                 id, email?, phone?, password?, role, nom, pays, langue, devise
                     role ∈ { BUYER, VENDOR, ADMIN }
Address              user, nom, téléphone, pays, ville, adresse, codePostal, instructions

Supplier             nom, type (CJ | TURN14 | INTERCARS | SHOPIFY | MANUAL | ALIEXPRESS | …),
                     statut, owner (User?), devise, margeParDéfaut, délaiTraitement,
                     plafondStockAffiché?, quotaSynchro, contact
SupplierZone         supplier ↔ pays desservis (+ délai et frais de port indicatifs)
SupplierCredential   supplier, clés API chiffrées — jamais en clair dans la base

Category             nom, slug, parent (arborescence)
Brand                équipementier (Bosch, Valeo, Denso…) ou constructeur
Product              référence, référencesÉquivalentes[], tecdocId?, nom, description,
                     brand, category, images[], poids, dimensions
Offer                product, supplier, sku, prixAchat, devise, stock, stockPlafonné,
                     synchroLe, délai, fraisPort, actif
                     → le prix de vente est calculé, jamais stocké en dur

VehicleMake / VehicleModel / VehicleEngine     base véhicules
Fitment              product ↔ vehicleEngine, source (TECDOC | ACES | FOURNISSEUR | MANUELLE)

Cart / CartItem      user?, session, offer, quantité, prixFigé, destination
Order                numéro, user, adresse, destination, total, devise, statut, créée
OrderItem            order, offer, quantité, prixUnitaire, prixAchatUnitaire (marge historisée)
SupplierOrder        order, supplier, statut, référenceFournisseur, transporteur,
                     numéroSuivi, confirméeLe, expédiéeLe, livréeLe
Payment / Refund / Payout                      encaissements, remboursements, reversements

SyncJob              supplier, type, statut, quotaConsommé, rapport
WebhookEvent         source, payload, traité        — idempotence
AuditLog             acteur, action, cible          — qui a changé quoi
FxRate               devise, taux, relevéLe, coussin
```

### 11.1 Cycle de vie d'une commande

```
PANIER
  └→ EN_ATTENTE_PAIEMENT ──(échec/expiration)──→ ABANDONNÉE
       └→ PAYÉE
            └→ TRANSMISE (au fournisseur)
                 ├→ CONFIRMÉE ──→ EXPÉDIÉE ──→ LIVRÉE ──→ CLÔTURÉE
                 ├→ REFUSÉE (rupture) ──→ REMBOURSÉE
                 └→ SANS_RÉPONSE (48 h) ──→ ANNULÉE ──→ REMBOURSÉE
```

Chaque sous-commande a son propre statut : dans un panier multi-fournisseurs, une partie peut être livrée pendant qu'une autre est remboursée. Le statut de la commande client se déduit de ses sous-commandes.

---

## 12. Écrans à produire

**Public / acheteur** — accueil avec recherche par véhicule et sélecteur de destination ; sélecteur véhicule (marque → modèle → année → motorisation) mémorisé dans « Mon garage » ; recherche par référence, VIN ou plaque ; résultats filtrables ; fiche pièce avec offres comparées, stock restant et délai par destination ; panier groupé par fournisseur ; tunnel de commande ; espace client avec suivi par sous-commande.

**Back-office vendeur** — tableau de bord des commandes à traiter ; gestion des pièces (création, import CSV, stock, prix) ; confirmation / refus / saisie du suivi ; reversements.

**Back-office admin** — supervision de toutes les commandes avec alertes sur les commandes bloquées ; fournisseurs (candidatures, marges, connecteurs, zones, quotas) ; état des synchronisations ; catalogue (modération, doublons, compatibilités) ; paiements et remboursements ; réglages (marges, taux de change, douane, zones).

---

## 13. Découpage en phases

### Phase 1 — Socle et catalogue multi-fournisseurs
Refonte du schéma Prisma, PostgreSQL, authentification. Modèle fournisseurs / offres / zones. Interface `SupplierConnector` + deux implémentations : **CJdropshipping** (compte déjà actif) et **vendeur manuel** (aucune API tierce). Synchro planifiée + différentielle + journal. Catalogue, recherche par référence, fiche pièce, panier avec vérification à la volée. Back-office admin minimal. **Commande transmise sans paiement en ligne**, le temps de valider le flux de bout en bout.

### Phase 2 — Fournisseurs spécialisés et recherche par véhicule
Connecteurs **Inter Cars** (Europe) et **Turn 14** (USA), sous réserve des comptes revendeur. Base véhicules et compatibilités (TecDoc ou données fournisseurs). Recherche par véhicule, VIN, plaque. Multi-devises et multi-langues complets.

### Phase 3 — Paiement et exécution automatisée
**Lengo Pay** (Afrique) puis carte bancaire (Europe, Amérique). Cycle complet des sous-commandes, relances, annulation automatique à 48 h, remboursements. Notifications client — réutilisation des briques n8n existantes (Telegram, journal, mail). Reversements fournisseurs.

### Phase 4 — Échelle
`ShopifyConnector`, `AliExpressConnector`, inscription autonome des vendeurs, avis clients, demande de devis pour pièce introuvable, recherche par photo, statistiques, application mobile.

---

## 14. Exigences transverses

- **Mobile d'abord**, y compris en 3G : page produit utilisable sous 3 s, images en WebP
- **Multi-langues et multi-devises** structurels, pas ajoutés après coup
- **Sécurité** : clés fournisseurs chiffrées, webhooks signés et idempotents, journal d'audit sur toute action admin, aucun secret dans le dépôt
- **Quotas d'API** : chaque connecteur respecte les limites de son fournisseur et les journalise ; dépasser une limite peut faire suspendre un compte revendeur
- **Traçabilité** : chaque commande reconstituable — qui a payé quoi, à quel prix d'achat, transmise quand, confirmée par qui

---

## 15. Questions ouvertes

| # | Question | Bloque |
|---|---|---|
| ~~1~~ | ~~Par quel marché on lance ?~~ → **Afrique** | ✅ tranché |
| 2 | Licence TecDoc, ou compatibilité approximative des fournisseurs ? | Phase 2 (recherche par véhicule) |
| ~~3~~ | ~~Port et douane inclus dans le prix affiché ?~~ → **oui, inclus** | ✅ tranché |
| 4 | Quelle entité juridique encaisse, et dans quel pays ? | Phase 3 (comptes marchand et revendeur) |
| 5 | Des comptes revendeur sont-ils déjà ouverts quelque part ? | Phase 2 |
| ~~6~~ | ~~Le catalogue CJ suffit-il pour démarrer ?~~ → **oui** | ✅ tranché |
| 7 | Devises et commissions de Lengo Pay | Phase 3 |

Les questions 4 et 5 demandent des démarches administratives. Elles ne dépendent pas du code et conditionnent les phases 2 et 3 : plus tôt elles démarrent, mieux c'est.
