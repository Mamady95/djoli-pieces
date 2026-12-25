/**
 * Jeu de données de départ.
 *
 * Il sert à faire tourner le portail de bout en bout sans dépendre d'une API
 * fournisseur : deux fournisseurs (CJdropshipping et un vendeur local à
 * Conakry), les zones de livraison africaines, les règles de douane et de
 * marge, une base véhicules limitée aux modèles réellement roulés en Afrique
 * de l'Ouest, et un catalogue de pièces courantes.
 *
 *   npm run db:seed
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

/** Pays du marché de lancement. */
const AFRICA = [
  { country: "GN", currency: "GNF", name: "Guinée" },
  { country: "CI", currency: "XOF", name: "Côte d'Ivoire" },
  { country: "SN", currency: "XOF", name: "Sénégal" },
  { country: "ML", currency: "XOF", name: "Mali" },
];

const CATEGORIES = [
  { slug: "freinage", name: "Freinage", children: [
    { slug: "freinage-plaquettes", name: "Plaquettes de frein" },
    { slug: "freinage-disques", name: "Disques de frein" },
  ]},
  { slug: "filtration", name: "Filtration", children: [
    { slug: "filtration-huile", name: "Filtres à huile" },
    { slug: "filtration-air", name: "Filtres à air" },
  ]},
  { slug: "moteur", name: "Moteur", children: [
    { slug: "moteur-distribution", name: "Distribution" },
    { slug: "moteur-allumage", name: "Allumage" },
  ]},
  { slug: "suspension", name: "Suspension et direction", children: [
    { slug: "suspension-amortisseurs", name: "Amortisseurs" },
    { slug: "suspension-rotules", name: "Rotules et biellettes" },
  ]},
  { slug: "electricite", name: "Électricité", children: [
    { slug: "electricite-batteries", name: "Batteries" },
  ]},
];

/** Les modèles les plus roulés en Afrique de l'Ouest. */
const VEHICLES = [
  { make: "Toyota", models: [
    { name: "Corolla", yearFrom: 2002, yearTo: 2019, engines: [
      { name: "1.4 VVT-i", fuel: "essence", displacementCc: 1398, powerHp: 97 },
      { name: "1.4 D-4D", fuel: "diesel", displacementCc: 1364, powerHp: 90 },
    ]},
    { name: "Hilux", yearFrom: 2005, yearTo: 2020, engines: [
      { name: "2.5 D-4D", fuel: "diesel", displacementCc: 2494, powerHp: 102 },
      { name: "3.0 D-4D", fuel: "diesel", displacementCc: 2982, powerHp: 171 },
    ]},
    { name: "RAV4", yearFrom: 2006, yearTo: 2018, engines: [
      { name: "2.0 VVT-i", fuel: "essence", displacementCc: 1987, powerHp: 152 },
    ]},
  ]},
  { make: "Peugeot", models: [
    { name: "206", yearFrom: 1998, yearTo: 2012, engines: [
      { name: "1.4 i", fuel: "essence", displacementCc: 1360, powerHp: 75 },
      { name: "1.4 HDi", fuel: "diesel", displacementCc: 1398, powerHp: 70 },
    ]},
    { name: "307", yearFrom: 2001, yearTo: 2009, engines: [
      { name: "1.6 HDi", fuel: "diesel", displacementCc: 1560, powerHp: 109 },
    ]},
  ]},
  { make: "Mercedes-Benz", models: [
    { name: "190 (W201)", yearFrom: 1982, yearTo: 1993, engines: [
      { name: "190 E 2.0", fuel: "essence", displacementCc: 1997, powerHp: 122 },
      { name: "190 D 2.5", fuel: "diesel", displacementCc: 2497, powerHp: 90 },
    ]},
  ]},
  { make: "Hyundai", models: [
    { name: "Starex / H-1", yearFrom: 2007, yearTo: 2021, engines: [
      { name: "2.5 CRDi", fuel: "diesel", displacementCc: 2497, powerHp: 136 },
    ]},
  ]},
  { make: "Nissan", models: [
    { name: "Almera", yearFrom: 2000, yearTo: 2006, engines: [
      { name: "1.5 dCi", fuel: "diesel", displacementCc: 1461, powerHp: 82 },
    ]},
  ]},
];

type SeedPart = {
  reference: string;
  name: string;
  brand: string;
  category: string;
  description: string;
  weightGrams: number;
  equivalents?: string[];
  fitments: Array<{ make: string; model: string; engine?: string }>;
  /** Offre CJ : prix d'achat en cents de dollar. */
  cj?: { sku: string; costUsdCents: number; stock: number };
  /** Offre du vendeur local : prix d'achat en GNF. */
  local?: { sku: string; costGnf: number; stock: number };
};

const PARTS: SeedPart[] = [
  {
    reference: "90915-YZZE1",
    name: "Filtre à huile",
    brand: "Toyota",
    category: "filtration-huile",
    description:
      "Filtre à huile d'origine pour moteurs essence Toyota. À remplacer à chaque vidange.",
    weightGrams: 280,
    equivalents: ["90915-10003", "OC 976"],
    fitments: [
      { make: "Toyota", model: "Corolla", engine: "1.4 VVT-i" },
      { make: "Toyota", model: "RAV4" },
    ],
    cj: { sku: "CJAUTOFH00912", costUsdCents: 420, stock: 1840 },
    local: { sku: "DJL-FH-COROLLA", costGnf: 45000, stock: 24 },
  },
  {
    reference: "04465-0K090",
    name: "Plaquettes de frein avant (jeu de 4)",
    brand: "Toyota",
    category: "freinage-plaquettes",
    description:
      "Jeu de plaquettes avant pour Hilux. Montage sur étrier d'origine, sans rodage particulier.",
    weightGrams: 1650,
    equivalents: ["GDB3426", "04465-0K240"],
    fitments: [
      { make: "Toyota", model: "Hilux", engine: "2.5 D-4D" },
      { make: "Toyota", model: "Hilux", engine: "3.0 D-4D" },
    ],
    cj: { sku: "CJAUTOPF04465", costUsdCents: 1890, stock: 640 },
    local: { sku: "DJL-PF-HILUX", costGnf: 280000, stock: 8 },
  },
  {
    reference: "0 986 452 041",
    name: "Filtre à air moteur",
    brand: "Bosch",
    category: "filtration-air",
    description: "Filtre à air papier plissé, filtration renforcée pour routes poussiéreuses.",
    weightGrams: 420,
    equivalents: ["C 2672/1"],
    fitments: [
      { make: "Peugeot", model: "206", engine: "1.4 i" },
      { make: "Peugeot", model: "206", engine: "1.4 HDi" },
    ],
    cj: { sku: "CJAUTOFA98645", costUsdCents: 560, stock: 920 },
  },
  {
    reference: "0 986 494 039",
    name: "Plaquettes de frein avant",
    brand: "Bosch",
    category: "freinage-plaquettes",
    description: "Plaquettes avant Bosch pour Peugeot 206 et 307.",
    weightGrams: 1280,
    equivalents: ["425215", "GDB1463"],
    fitments: [
      { make: "Peugeot", model: "206" },
      { make: "Peugeot", model: "307", engine: "1.6 HDi" },
    ],
    cj: { sku: "CJAUTOPF49403", costUsdCents: 1340, stock: 410 },
    local: { sku: "DJL-PF-206", costGnf: 195000, stock: 15 },
  },
  {
    reference: "KTB 575",
    name: "Kit de distribution",
    brand: "Dayco",
    category: "moteur-distribution",
    description:
      "Kit complet : courroie, galet tendeur et galet enrouleur. Remplacement conseillé tous les 100 000 km.",
    weightGrams: 2100,
    fitments: [{ make: "Peugeot", model: "307", engine: "1.6 HDi" }],
    cj: { sku: "CJAUTOKD00575", costUsdCents: 3250, stock: 180 },
  },
  {
    reference: "FR7DC+",
    name: "Bougie d'allumage (jeu de 4)",
    brand: "Bosch",
    category: "moteur-allumage",
    description: "Bougies à électrode cuivre, jeu de 4 pour moteurs essence 4 cylindres.",
    weightGrams: 240,
    fitments: [
      { make: "Toyota", model: "Corolla", engine: "1.4 VVT-i" },
      { make: "Mercedes-Benz", model: "190 (W201)", engine: "190 E 2.0" },
    ],
    cj: { sku: "CJAUTOBG07DC4", costUsdCents: 780, stock: 2400 },
  },
  {
    reference: "334 836",
    name: "Amortisseur avant (à l'unité)",
    brand: "Monroe",
    category: "suspension-amortisseurs",
    description:
      "Amortisseur à gaz avant. À remplacer par paire pour conserver un freinage équilibré.",
    weightGrams: 3200,
    fitments: [{ make: "Toyota", model: "Corolla" }],
    cj: { sku: "CJAUTOAM33483", costUsdCents: 2450, stock: 95 },
    local: { sku: "DJL-AM-COROLLA", costGnf: 420000, stock: 6 },
  },
  {
    reference: "SB-6912",
    name: "Rotule de direction",
    brand: "Febi",
    category: "suspension-rotules",
    description: "Rotule axiale de direction, livrée avec goupille et écrou.",
    weightGrams: 560,
    fitments: [{ make: "Hyundai", model: "Starex / H-1", engine: "2.5 CRDi" }],
    cj: { sku: "CJAUTORD69120", costUsdCents: 1120, stock: 320 },
  },
  {
    reference: "S4 005",
    name: "Batterie 60 Ah 540 A",
    brand: "Bosch",
    category: "electricite-batteries",
    description:
      "Batterie plomb 12 V, 60 Ah. Livrée chargée. Le port est élevé : le poids pèse sur le prix.",
    weightGrams: 14500,
    fitments: [
      { make: "Peugeot", model: "206" },
      { make: "Nissan", model: "Almera", engine: "1.5 dCi" },
    ],
    local: { sku: "DJL-BAT-60AH", costGnf: 680000, stock: 11 },
  },
  {
    reference: "0 986 479 R04",
    name: "Disque de frein avant (à l'unité)",
    brand: "Bosch",
    category: "freinage-disques",
    description: "Disque ventilé avant, diamètre 255 mm. À remplacer par paire.",
    weightGrams: 5400,
    fitments: [{ make: "Toyota", model: "Corolla", engine: "1.4 D-4D" }],
    cj: { sku: "CJAUTODF479R0", costUsdCents: 2180, stock: 140 },
  },
];

async function main() {
  console.log("Nettoyage…");
  // Ordre imposé par les clés étrangères.
  await prisma.$transaction([
    prisma.session.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.supplierOrder.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.order.deleteMany(),
    prisma.cartItem.deleteMany(),
    prisma.cart.deleteMany(),
    prisma.fitment.deleteMany(),
    prisma.productReference.deleteMany(),
    prisma.productImage.deleteMany(),
    prisma.offer.deleteMany(),
    prisma.marginRule.deleteMany(),
    prisma.product.deleteMany(),
    prisma.garageVehicle.deleteMany(),
    prisma.vehicleEngine.deleteMany(),
    prisma.vehicleModel.deleteMany(),
    prisma.vehicleMake.deleteMany(),
    prisma.category.deleteMany(),
    prisma.brand.deleteMany(),
    prisma.supplierZone.deleteMany(),
    prisma.supplierCredential.deleteMany(),
    prisma.syncJob.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.dutyRule.deleteMany(),
    prisma.fxRate.deleteMany(),
    prisma.address.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  console.log("Taux de change…");
  await prisma.fxRate.createMany({
    data: [
      // Taux indicatifs : à remplacer par une source réelle avant la mise en
      // ligne. Le coussin protège la marge entre l'encaissement et le
      // règlement du fournisseur.
      { base: "USD", quote: "GNF", rate: "8600", bufferBps: 400, source: "saisie manuelle" },
      { base: "USD", quote: "XOF", rate: "600", bufferBps: 300, source: "saisie manuelle" },
      { base: "USD", quote: "EUR", rate: "0.92", bufferBps: 200, source: "saisie manuelle" },
      { base: "GNF", quote: "XOF", rate: "0.0698", bufferBps: 400, source: "saisie manuelle" },
    ],
  });

  console.log("Catégories…");
  const categoryIds = new Map<string, string>();
  for (const [position, category] of CATEGORIES.entries()) {
    const parent = await prisma.category.create({
      data: { name: category.name, slug: category.slug, position },
    });
    categoryIds.set(category.slug, parent.id);
    for (const [childPosition, child] of category.children.entries()) {
      const created = await prisma.category.create({
        data: {
          name: child.name,
          slug: child.slug,
          parentId: parent.id,
          position: childPosition,
        },
      });
      categoryIds.set(child.slug, created.id);
    }
  }

  console.log("Droits de douane…");
  // Estimations de départ, à affiner par pays. Décision du cahier des charges :
  // la douane est incluse dans le prix affiché.
  for (const zone of AFRICA) {
    await prisma.dutyRule.create({
      data: {
        country: zone.country,
        categoryId: null,
        rateBps: 2000,
        fixedMinor: 0,
        note: "Estimation par défaut, toutes catégories",
      },
    });
    await prisma.dutyRule.create({
      data: {
        country: zone.country,
        categoryId: categoryIds.get("electricite-batteries")!,
        rateBps: 2750,
        note: "Batteries : taxation plus lourde et transport contraint",
      },
    });
  }

  console.log("Véhicules…");
  const engineIds = new Map<string, string>();
  for (const make of VEHICLES) {
    const createdMake = await prisma.vehicleMake.create({
      data: { name: make.make, slug: slugify(make.make) },
    });
    for (const model of make.models) {
      const createdModel = await prisma.vehicleModel.create({
        data: {
          makeId: createdMake.id,
          name: model.name,
          slug: slugify(model.name),
          yearFrom: model.yearFrom,
          yearTo: model.yearTo,
        },
      });
      for (const engine of model.engines) {
        const createdEngine = await prisma.vehicleEngine.create({
          data: {
            modelId: createdModel.id,
            name: engine.name,
            fuel: engine.fuel,
            displacementCc: engine.displacementCc,
            powerHp: engine.powerHp,
            yearFrom: model.yearFrom,
            yearTo: model.yearTo,
          },
        });
        engineIds.set(`${make.make}|${model.name}|${engine.name}`, createdEngine.id);
      }
    }
  }

  console.log("Comptes du back-office…");
  // Mots de passe de démonstration : à changer avant toute mise en ligne.
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "djoli-admin";
  const vendorPassword = process.env.SEED_VENDOR_PASSWORD ?? "djoli-vendeur";

  const admin = await prisma.user.create({
    data: {
      email: "admin@djolipieces.com",
      phone: "+224600000001",
      fullName: "Administration Djoli",
      role: "ADMIN",
      country: "GN",
      currency: "GNF",
      password: await bcrypt.hash(adminPassword, 10),
    },
  });

  const vendor = await prisma.user.create({
    data: {
      email: "madina@djolipieces.com",
      phone: "+224600000002",
      fullName: "Auto Pièces Madina",
      role: "VENDOR",
      country: "GN",
      currency: "GNF",
      password: await bcrypt.hash(vendorPassword, 10),
    },
  });

  console.log("Fournisseurs…");
  const cj = await prisma.supplier.create({
    data: {
      name: "CJdropshipping",
      slug: "cjdropshipping",
      type: "CJ",
      // Le compte CJ est actif, donc ses offres sont vendables. Tant que la
      // vraie clé d'API n'est pas saisie, le connecteur tourne en mode
      // simulation : un faux serveur répond comme CJ, ce qui permet
      // d'éprouver tout le flux. À couper avant la moindre vente réelle.
      status: "ACTIVE",
      simulationMode: true,
      originCountry: "CN",
      currency: "USD",
      defaultMarginBps: 3500,
      processingDays: 3,
      catalogSyncMinHours: 24,
      stockSyncMinMinutes: 30,
      notes:
        "Mode simulation : un faux serveur répond à la place de l'API CJ. " +
        "Saisir l'e-mail et la clé d'API dans le back-office, puis couper la simulation.",
      zones: {
        create: AFRICA.map((zone) => ({
          country: zone.country,
          // Port indicatif en cents de dollar, à remplacer par le calcul en
          // temps réel de l'API fret à chaque ajout au panier.
          shippingMinor: zone.country === "GN" ? 980 : 850,
          leadTimeMinDays: 12,
          leadTimeMaxDays: 25,
        })),
      },
    },
  });

  const local = await prisma.supplier.create({
    data: {
      name: "Auto Pièces Madina",
      slug: "auto-pieces-madina",
      type: "MANUAL",
      status: "ACTIVE",
      ownerId: vendor.id,
      originCountry: "GN", // vendeur local : aucune importation, donc aucune douane
      currency: "GNF",
      defaultMarginBps: 1800,
      processingDays: 1,
      contactPhone: "+224600000000",
      contactWhatsapp: "+224600000000",
      notes: "Vendeur local au marché de Madina, Conakry. Confirme ses commandes à la main.",
      zones: {
        create: [
          {
            country: "GN",
            shippingMinor: 35_000,
            freeFromMinor: 1_500_000,
            leadTimeMinDays: 1,
            leadTimeMaxDays: 3,
          },
        ],
      },
    },
  });

  console.log("Règles de marge…");
  await prisma.marginRule.createMany({
    data: [
      { scope: "GLOBAL", marginBps: 3000 },
      // Les batteries voyagent mal : marge réduite pour rester vendables.
      { scope: "CATEGORY", categoryId: categoryIds.get("electricite-batteries")!, marginBps: 1500 },
      // Un vendeur local n'a ni port international ni douane à couvrir.
      { scope: "SUPPLIER", supplierId: local.id, marginBps: 1800 },
    ],
  });

  console.log("Catalogue…");
  for (const part of PARTS) {
    const brand = await prisma.brand.upsert({
      where: { slug: slugify(part.brand) },
      update: {},
      create: { name: part.brand, slug: slugify(part.brand) },
    });

    const product = await prisma.product.create({
      data: {
        reference: part.reference,
        slug: slugify(`${part.reference}-${part.name}`),
        name: part.name,
        description: part.description,
        brandId: brand.id,
        categoryId: categoryIds.get(part.category)!,
        weightGrams: part.weightGrams,
        references: {
          create: (part.equivalents ?? []).map((reference) => ({
            reference,
            kind: "EQUIVALENT",
          })),
        },
      },
    });

    // Compatibilités : sans moteur précisé, la pièce va sur toutes les
    // motorisations du modèle.
    for (const fitment of part.fitments) {
      const keys = [...engineIds.keys()].filter((key) => {
        const [make, model, engine] = key.split("|");
        if (make !== fitment.make || model !== fitment.model) return false;
        return fitment.engine ? engine === fitment.engine : true;
      });
      for (const key of keys) {
        await prisma.fitment.create({
          data: { productId: product.id, engineId: engineIds.get(key)!, source: "MANUAL" },
        });
      }
    }

    if (part.cj) {
      await prisma.offer.create({
        data: {
          productId: product.id,
          supplierId: cj.id,
          sku: part.cj.sku,
          costMinor: part.cj.costUsdCents,
          currency: "USD",
          stock: part.cj.stock,
          stockSyncedAt: new Date(),
          priceSyncedAt: new Date(),
        },
      });
    }

    if (part.local) {
      await prisma.offer.create({
        data: {
          productId: product.id,
          supplierId: local.id,
          sku: part.local.sku,
          costMinor: part.local.costGnf,
          currency: "GNF",
          stock: part.local.stock,
          stockSyncedAt: new Date(),
          priceSyncedAt: new Date(),
        },
      });
    }
  }

  const counts = {
    pièces: await prisma.product.count(),
    offres: await prisma.offer.count(),
    compatibilités: await prisma.fitment.count(),
    motorisations: await prisma.vehicleEngine.count(),
    fournisseurs: await prisma.supplier.count(),
  };
  console.log("Terminé :", counts);
  console.log(
    `\nComptes du back-office :\n` +
      `  Administration : admin@djolipieces.com / ${adminPassword}\n` +
      `  Vendeur        : madina@djolipieces.com / ${vendorPassword}\n` +
      `  À changer avant toute mise en ligne.`,
  );
  void admin;
}

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
