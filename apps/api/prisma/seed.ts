import { PrismaClient, StoreTheme } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";

const prisma = new PrismaClient();

// ── Password helpers (mirrors auth.service.ts) ───────────────────────────────
function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}
function derivePassword(password: string) {
  return sha256(`marketplace-password\0${password}`);
}
async function hashPassword(password: string) {
  return bcrypt.hash(derivePassword(password), 10);
}

// ── Image helper: reliable placeholder images at 4:5 ratio ──────────────────
function img(seed: string) {
  return `https://picsum.photos/seed/${seed}/640/800`;
}

async function main() {
  const existing = await prisma.store.count();
  if (existing > 0) {
    console.log(`Already seeded (${existing} stores). Run with --force to reseed.`);
    return;
  }

  // ── Categories ─────────────────────────────────────────────────────────────
  console.log("Creating categories…");
  const [fashion, accessories, homeDecor, footwear, kids] = await Promise.all([
    prisma.category.create({ data: { name: "Women's Fashion", slug: "womens-fashion" } }),
    prisma.category.create({ data: { name: "Accessories", slug: "accessories" } }),
    prisma.category.create({ data: { name: "Home Decor", slug: "home-decor" } }),
    prisma.category.create({ data: { name: "Footwear", slug: "footwear" } }),
    prisma.category.create({ data: { name: "Kids & Baby", slug: "kids-baby" } }),
  ]);

  // ── Store 1: Karachi Threads ───────────────────────────────────────────────
  console.log("Creating Karachi Threads…");
  const pw = await hashPassword("Password123!");

  const user1 = await prisma.user.create({
    data: {
      role: ["SELLER"],
      passwordHash: pw,
      firstName: "Amna",
      lastName: "Sheikh",
      contacts: {
        create: [
          { type: "EMAIL", value: "amna@karachi-threads.test", isPrimary: true, verifiedAt: new Date() },
          { type: "PHONE", value: "+923001111111", isPrimary: true, verifiedAt: new Date() },
        ],
      },
      sellerProfile: {
        create: {
          displayName: "Karachi Threads",
          stores: {
            create: {
              name: "Karachi Threads",
              slug: "karachi-threads",
              bio: "Curated women's wear inspired by Karachi's vibrant culture — lawn suits, embroidered kameez, and contemporary silhouettes.",
              theme: StoreTheme.MINIMAL,
              primaryColor: "#c2410c",
              active: true,
            },
          },
        },
      },
    },
    include: { sellerProfile: { include: { stores: true } } },
  });
  const s1 = user1.sellerProfile!.stores[0]!;

  // Products for Karachi Threads
  await createProduct(s1.id, {
    name: "Floral Lawn Suit",
    slug: "floral-lawn-suit",
    description: "A breezy three-piece lawn suit with hand-block floral print. Includes printed dupatta and dyed trouser.",
    categoryId: fashion.id,
    images: [img("floral-lawn-1"), img("floral-lawn-2")],
    variants: [
      { sku: "FLS-S", attrs: { Size: "S" }, price: 3200, qty: 12 },
      { sku: "FLS-M", attrs: { Size: "M" }, price: 3200, qty: 20 },
      { sku: "FLS-L", attrs: { Size: "L" }, price: 3200, qty: 15 },
      { sku: "FLS-XL", attrs: { Size: "XL" }, price: 3400, qty: 8 },
    ],
  });

  await createProduct(s1.id, {
    name: "Embroidered Chikan Kameez",
    slug: "embroidered-chikan-kameez",
    description: "Delicate chikankari embroidery on soft cotton voile. Perfect for formal evenings and eid gatherings.",
    categoryId: fashion.id,
    images: [img("chikan-kameez-1"), img("chikan-kameez-2")],
    compareAtPrice: 5500,
    variants: [
      { sku: "ECK-S", attrs: { Size: "S" }, price: 4200, qty: 6 },
      { sku: "ECK-M", attrs: { Size: "M" }, price: 4200, qty: 10 },
      { sku: "ECK-L", attrs: { Size: "L" }, price: 4200, qty: 7 },
    ],
  });

  await createProduct(s1.id, {
    name: "Cotton Palazzo Co-Ord Set",
    slug: "cotton-palazzo-coord-set",
    description: "Relaxed cotton crop top paired with wide-leg palazzo trousers. Effortlessly chic for summer.",
    categoryId: fashion.id,
    images: [img("palazzo-coord-1"), img("palazzo-coord-2")],
    variants: [
      { sku: "CPC-S", attrs: { Size: "S", Color: "Sage" }, price: 2800, qty: 14 },
      { sku: "CPC-M", attrs: { Size: "M", Color: "Sage" }, price: 2800, qty: 18 },
      { sku: "CPC-L", attrs: { Size: "L", Color: "Sage" }, price: 2800, qty: 10 },
      { sku: "CPC-S-RO", attrs: { Size: "S", Color: "Rose" }, price: 2800, qty: 9 },
      { sku: "CPC-M-RO", attrs: { Size: "M", Color: "Rose" }, price: 2800, qty: 12 },
    ],
  });

  await createProduct(s1.id, {
    name: "Hand-block Printed Dupatta",
    slug: "hand-block-printed-dupatta",
    description: "Artisan hand-block printed pure cotton dupatta. Each piece is unique — slight variations are part of its charm.",
    categoryId: accessories.id,
    images: [img("dupatta-block-1")],
    variants: [
      { sku: "HBD-MUL", attrs: { Color: "Multicolor" }, price: 1200, qty: 30 },
      { sku: "HBD-IND", attrs: { Color: "Indigo" }, price: 1200, qty: 25 },
    ],
  });

  await createProduct(s1.id, {
    name: "Linen Shirt Dress",
    slug: "linen-shirt-dress",
    description: "Oversized linen shirt dress with statement buttons. Pairs effortlessly with flats or sneakers.",
    categoryId: fashion.id,
    images: [img("linen-dress-1"), img("linen-dress-2")],
    variants: [
      { sku: "LSD-XS", attrs: { Size: "XS" }, price: 3800, qty: 5 },
      { sku: "LSD-S", attrs: { Size: "S" }, price: 3800, qty: 11 },
      { sku: "LSD-M", attrs: { Size: "M" }, price: 3800, qty: 14 },
      { sku: "LSD-L", attrs: { Size: "L" }, price: 3800, qty: 8 },
    ],
  });

  // ── Store 2: Lahore Luxe ───────────────────────────────────────────────────
  console.log("Creating Lahore Luxe…");
  const user2 = await prisma.user.create({
    data: {
      role: ["SELLER"],
      passwordHash: pw,
      firstName: "Hira",
      lastName: "Baig",
      contacts: {
        create: [
          { type: "EMAIL", value: "hira@lahore-luxe.test", isPrimary: true, verifiedAt: new Date() },
          { type: "PHONE", value: "+923212222222", isPrimary: true, verifiedAt: new Date() },
        ],
      },
      sellerProfile: {
        create: {
          displayName: "Lahore Luxe",
          stores: {
            create: {
              name: "Lahore Luxe",
              slug: "lahore-luxe",
              bio: "Handcrafted accessories from the heart of Lahore. Statement bags, jewellery, and pieces made by master artisans.",
              theme: StoreTheme.MINIMAL,
              primaryColor: "#7c3aed",
              active: true,
            },
          },
        },
      },
    },
    include: { sellerProfile: { include: { stores: true } } },
  });
  const s2 = user2.sellerProfile!.stores[0]!;

  await createProduct(s2.id, {
    name: "Handcrafted Leather Tote",
    slug: "handcrafted-leather-tote",
    description: "Full-grain leather tote handstitched in Lahore. Spacious interior, brass hardware, and an antique brass zipper pocket.",
    categoryId: accessories.id,
    images: [img("leather-tote-1"), img("leather-tote-2")],
    compareAtPrice: 8500,
    variants: [
      { sku: "HLT-TAN", attrs: { Color: "Tan" }, price: 6800, qty: 8 },
      { sku: "HLT-BLK", attrs: { Color: "Black" }, price: 6800, qty: 5 },
    ],
  });

  await createProduct(s2.id, {
    name: "Silver Jhumka Earrings",
    slug: "silver-jhumka-earrings",
    description: "92.5 sterling silver jhumkas with intricate filigree work and a single freshwater pearl drop.",
    categoryId: accessories.id,
    images: [img("jhumka-silver-1")],
    variants: [
      { sku: "SJE-ONE", attrs: {}, price: 2200, qty: 20 },
    ],
  });

  await createProduct(s2.id, {
    name: "Kundan Choker Set",
    slug: "kundan-choker-set",
    description: "Traditional kundan choker with matching maang tikka and jhumka earrings. Set in gold-plated brass with green onyx stones.",
    categoryId: accessories.id,
    images: [img("kundan-choker-1"), img("kundan-choker-2")],
    compareAtPrice: 5500,
    variants: [
      { sku: "KCS-GRN", attrs: { Stone: "Green Onyx" }, price: 4200, qty: 7 },
      { sku: "KCS-RUB", attrs: { Stone: "Ruby Red" }, price: 4200, qty: 4 },
    ],
  });

  await createProduct(s2.id, {
    name: "Ratan Clutch Bag",
    slug: "ratan-clutch-bag",
    description: "Hand-woven ratan clutch with a silk lining and magnetic clasp. Light and perfect for weddings.",
    categoryId: accessories.id,
    images: [img("ratan-clutch-1")],
    variants: [
      { sku: "RCB-NAT", attrs: { Color: "Natural" }, price: 1800, qty: 15 },
      { sku: "RCB-BLK", attrs: { Color: "Black" }, price: 1800, qty: 12 },
    ],
  });

  await createProduct(s2.id, {
    name: "Oxidised Cuff Bracelet",
    slug: "oxidised-cuff-bracelet",
    description: "Bold oxidised silver cuff with traditional Mughal-era engravings. One-size adjustable.",
    categoryId: accessories.id,
    images: [img("oxidised-cuff-1")],
    variants: [
      { sku: "OCB-ONE", attrs: {}, price: 950, qty: 25 },
    ],
  });

  // ── Store 3: Desi Casa ─────────────────────────────────────────────────────
  console.log("Creating Desi Casa…");
  const user3 = await prisma.user.create({
    data: {
      role: ["SELLER"],
      passwordHash: pw,
      firstName: "Zara",
      lastName: "Malik",
      contacts: {
        create: [
          { type: "EMAIL", value: "zara@desi-casa.test", isPrimary: true, verifiedAt: new Date() },
          { type: "PHONE", value: "+923333333333", isPrimary: true, verifiedAt: new Date() },
        ],
      },
      sellerProfile: {
        create: {
          displayName: "Desi Casa",
          stores: {
            create: {
              name: "Desi Casa",
              slug: "desi-casa",
              bio: "Artisan home decor celebrating Pakistan's rich craft traditions — pottery, block prints, and handmade treasures.",
              theme: StoreTheme.CLASSIC,
              primaryColor: "#92400e",
              active: true,
            },
          },
        },
      },
    },
    include: { sellerProfile: { include: { stores: true } } },
  });
  const s3 = user3.sellerProfile!.stores[0]!;

  await createProduct(s3.id, {
    name: "Hand-painted Pottery Vase",
    slug: "hand-painted-pottery-vase",
    description: "Wheel-thrown terracotta vase with hand-painted blue and white geometric patterns. Signed by the artisan.",
    categoryId: homeDecor.id,
    images: [img("pottery-vase-1"), img("pottery-vase-2")],
    variants: [
      { sku: "HPV-SM", attrs: { Size: "Small (20cm)" }, price: 1800, qty: 10 },
      { sku: "HPV-LG", attrs: { Size: "Large (35cm)" }, price: 3200, qty: 6 },
    ],
  });

  await createProduct(s3.id, {
    name: "Ralli Patchwork Cushion Cover",
    slug: "ralli-patchwork-cushion-cover",
    description: "Traditional Sindhi ralli patchwork cushion cover made from upcycled fabrics. 45×45cm, zip closure.",
    categoryId: homeDecor.id,
    images: [img("ralli-cushion-1")],
    compareAtPrice: 1500,
    variants: [
      { sku: "RPC-RED", attrs: { Color: "Red & Gold" }, price: 1100, qty: 18 },
      { sku: "RPC-BLU", attrs: { Color: "Blue & White" }, price: 1100, qty: 14 },
    ],
  });

  await createProduct(s3.id, {
    name: "Camel Bone Mirror Frame",
    slug: "camel-bone-mirror-frame",
    description: "Intricate camel bone inlay frame with beveled mirror. A statement piece for any room. 40×50cm.",
    categoryId: homeDecor.id,
    images: [img("bone-mirror-1"), img("bone-mirror-2")],
    variants: [
      { sku: "CBM-ONE", attrs: {}, price: 4500, qty: 5 },
    ],
  });

  await createProduct(s3.id, {
    name: "Block Print Table Runner",
    slug: "block-print-table-runner",
    description: "Cotton table runner with hand-block printed indigo floral motifs. 40×150cm. Machine washable.",
    categoryId: homeDecor.id,
    images: [img("table-runner-1")],
    variants: [
      { sku: "BPT-IND", attrs: { Color: "Indigo" }, price: 1400, qty: 22 },
      { sku: "BPT-TER", attrs: { Color: "Terracotta" }, price: 1400, qty: 16 },
    ],
  });

  await createProduct(s3.id, {
    name: "Mango Wood Serving Board",
    slug: "mango-wood-serving-board",
    description: "Live-edge mango wood charcuterie and serving board. Each piece has a unique grain. Food safe, oiled finish.",
    categoryId: homeDecor.id,
    images: [img("mango-board-1")],
    compareAtPrice: 2800,
    variants: [
      { sku: "MWS-SM", attrs: { Size: "Small" }, price: 1800, qty: 9 },
      { sku: "MWS-LG", attrs: { Size: "Large" }, price: 2200, qty: 7 },
    ],
  });

  // ── Store 4: Sole Society ──────────────────────────────────────────────────
  console.log("Creating Sole Society…");
  const user4 = await prisma.user.create({
    data: {
      role: ["SELLER"],
      passwordHash: pw,
      firstName: "Farhan",
      lastName: "Qureshi",
      contacts: {
        create: [
          { type: "EMAIL", value: "farhan@sole-society.test", isPrimary: true, verifiedAt: new Date() },
          { type: "PHONE", value: "+923444444444", isPrimary: true, verifiedAt: new Date() },
        ],
      },
      sellerProfile: {
        create: {
          displayName: "Sole Society",
          stores: {
            create: {
              name: "Sole Society",
              slug: "sole-society",
              bio: "Traditional and contemporary Pakistani footwear. Khussa, mojari, and leather sandals crafted by master cobblers.",
              theme: StoreTheme.MINIMAL,
              primaryColor: "#1d4ed8",
              active: true,
            },
          },
        },
      },
    },
    include: { sellerProfile: { include: { stores: true } } },
  });
  const s4 = user4.sellerProfile!.stores[0]!;

  await createProduct(s4.id, {
    name: "Embroidered Khussa",
    slug: "embroidered-khussa",
    description: "Handstitched leather khussa with silk thread embroidery. Traditional Punjabi craftsmanship for modern feet.",
    categoryId: footwear.id,
    images: [img("khussa-emb-1"), img("khussa-emb-2")],
    variants: [
      { sku: "EK-37", attrs: { Size: "37" }, price: 2800, qty: 8 },
      { sku: "EK-38", attrs: { Size: "38" }, price: 2800, qty: 12 },
      { sku: "EK-39", attrs: { Size: "39" }, price: 2800, qty: 10 },
      { sku: "EK-40", attrs: { Size: "40" }, price: 2800, qty: 6 },
      { sku: "EK-41", attrs: { Size: "41" }, price: 2800, qty: 4 },
    ],
  });

  await createProduct(s4.id, {
    name: "Kolhapuri Sandal",
    slug: "kolhapuri-sandal",
    description: "Hand-stitched leather Kolhapuri sandals with a traditional toe-ring fastening. Durable and breathable.",
    categoryId: footwear.id,
    images: [img("kolhapuri-1")],
    compareAtPrice: 2200,
    variants: [
      { sku: "KS-37", attrs: { Size: "37" }, price: 1600, qty: 10 },
      { sku: "KS-38", attrs: { Size: "38" }, price: 1600, qty: 14 },
      { sku: "KS-39", attrs: { Size: "39" }, price: 1600, qty: 11 },
      { sku: "KS-40", attrs: { Size: "40" }, price: 1600, qty: 8 },
    ],
  });

  await createProduct(s4.id, {
    name: "Leather Mojari",
    slug: "leather-mojari",
    description: "Classic pointed-toe mojari in vegetable-tanned leather. Lightweight with a padded insole for all-day comfort.",
    categoryId: footwear.id,
    images: [img("mojari-leather-1"), img("mojari-leather-2")],
    variants: [
      { sku: "LM-BRN-39", attrs: { Size: "39", Color: "Brown" }, price: 3200, qty: 7 },
      { sku: "LM-BRN-40", attrs: { Size: "40", Color: "Brown" }, price: 3200, qty: 9 },
      { sku: "LM-BRN-41", attrs: { Size: "41", Color: "Brown" }, price: 3200, qty: 5 },
      { sku: "LM-BLK-39", attrs: { Size: "39", Color: "Black" }, price: 3200, qty: 6 },
      { sku: "LM-BLK-40", attrs: { Size: "40", Color: "Black" }, price: 3200, qty: 8 },
    ],
  });

  console.log("✓ Seed complete.");
  console.log("  Stores: Karachi Threads, Lahore Luxe, Desi Casa, Sole Society");
  console.log("  Seller login (all): Password123!");
  console.log("  amna@karachi-threads.test / hira@lahore-luxe.test / zara@desi-casa.test / farhan@sole-society.test");
}

// ── Helper: create a product with variants and inventory ─────────────────────
async function createProduct(
  storeId: string,
  opts: {
    name: string;
    slug: string;
    description: string;
    categoryId: string;
    images: string[];
    compareAtPrice?: number;
    variants: Array<{
      sku: string;
      attrs: Record<string, string>;
      price: number;
      qty: number;
    }>;
  },
) {
  await prisma.product.create({
    data: {
      storeId,
      categoryId: opts.categoryId,
      name: opts.name,
      slug: opts.slug,
      description: opts.description,
      active: true,
      images: {
        create: opts.images.map((url, i) => ({ url, position: i })),
      },
      variants: {
        create: opts.variants.map((v) => ({
          storeId,
          sku: v.sku,
          attributes: v.attrs,
          price: v.price,
          inventory: { create: { quantity: v.qty } },
        })),
      },
    },
  });
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
