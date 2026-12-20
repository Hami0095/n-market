import type {
  ProductCard,
  ProductDetail,
  ProductVariant,
  StoreRef,
} from "@marketplace/types";
import { pkr } from "../format";
import { mockStores } from "./stores";
import { placeholderProductImage } from "./images";

function storeRef(username: string): StoreRef {
  const store = mockStores.find((candidate) => candidate.username === username);
  if (!store) throw new Error(`Unknown sample store: ${username}`);
  return {
    id: store.id,
    name: store.name,
    username: store.username,
    logoUrl: store.logoUrl,
  };
}

type SeedProduct = {
  slug: string;
  name: string;
  description: string;
  store: string;
  category: { id: string; name: string };
  price: number;
  compareAtPrice?: number;
  imageCount: number;
  createdAt: string;
  /** Option name → values. Expanded into variants below. */
  options?: Record<string, string[]>;
  stockPerVariant?: number;
  stockOnHand?: number;
  badge?: ProductCard["badge"];
};

const CLOTHING = { id: "cat_clothing", name: "Clothing" };
const JEWELLERY = { id: "cat_jewellery", name: "Jewellery" };
const HOME = { id: "cat_home-ceramics", name: "Home & Ceramics" };
const TECH = { id: "cat_tech-desk", name: "Tech & Desk" };
const LEATHER = { id: "cat_leather-goods", name: "Leather Goods" };
const PANTRY = { id: "cat_pantry", name: "Pantry" };
const STATIONERY = { id: "cat_stationery", name: "Stationery" };
const WINTER = { id: "cat_winterwear", name: "Winterwear" };

const seeds: SeedProduct[] = [
  {
    slug: "block-print-lawn-kurta-sage",
    name: "Block-Print Lawn Kurta — Sage",
    description:
      "A straight-cut lawn kurta hand-block printed in a small Lahore workshop. Side slits, full-length sleeves and a covered placket. The sage dye is mineral-based, so expect it to soften a shade after the first few washes.\n\nUnstitched trousers are not included.",
    store: "sanathreadworks",
    category: CLOTHING,
    price: 4850,
    compareAtPrice: 6200,
    imageCount: 4,
    createdAt: "2026-11-18T06:00:00.000Z",
    options: { Size: ["XS", "S", "M", "L", "XL"] },
    stockPerVariant: 6,
    badge: "TRENDING",
  },
  {
    slug: "indigo-cotton-shirt-dress",
    name: "Indigo Cotton Shirt Dress",
    description:
      "Mid-weight handloom cotton, dyed with natural indigo. Button-through front, patch pocket and a tie belt you can leave off. Falls below the calf on most heights.",
    store: "sanathreadworks",
    category: CLOTHING,
    price: 7400,
    imageCount: 3,
    createdAt: "2026-10-28T06:00:00.000Z",
    options: { Size: ["S", "M", "L"] },
    stockPerVariant: 4,
  },
  {
    slug: "gul-e-lala-dupatta",
    name: "Gul-e-Lala Printed Dupatta",
    description:
      "Two and a half metres of soft voile, screen printed with a tulip motif drawn in-house. Finished with a rolled hem.",
    store: "sanathreadworks",
    category: CLOTHING,
    price: 2250,
    imageCount: 2,
    createdAt: "2026-12-02T06:00:00.000Z",
    stockOnHand: 23,
  },
  {
    slug: "speckled-stoneware-mug",
    name: "Speckled Stoneware Mug — 300ml",
    description:
      "Thrown on the wheel and glazed in a matte oatmeal with iron speckle. Holds a generous 300ml, which is a full mug of doodh patti. Dishwasher and microwave safe.\n\nSlight variation between pieces is expected — that is the point.",
    store: "karachikiln",
    category: HOME,
    price: 1850,
    imageCount: 3,
    createdAt: "2026-11-30T06:00:00.000Z",
    options: { Glaze: ["Oatmeal", "Ash Grey", "Deep Green"] },
    stockPerVariant: 12,
    badge: "TRENDING",
  },
  {
    slug: "ribbed-planter-medium",
    name: "Ribbed Planter — Medium",
    description:
      "A hand-ribbed planter with a drainage hole and matching saucer. Fits a six-inch nursery pot. Unglazed on the outside so the clay breathes.",
    store: "karachikiln",
    category: HOME,
    price: 3400,
    compareAtPrice: 3900,
    imageCount: 2,
    createdAt: "2026-09-14T06:00:00.000Z",
    stockOnHand: 8,
  },
  {
    slug: "serving-bowl-set-of-two",
    name: "Serving Bowl — Set of Two",
    description:
      "Wide, shallow bowls for salan, salad or fruit. Glazed inside, raw rim. Sold as a pair.",
    store: "karachikiln",
    category: HOME,
    price: 5200,
    imageCount: 3,
    createdAt: "2026-08-22T06:00:00.000Z",
    stockOnHand: 3,
    badge: "LOW_STOCK",
  },
  {
    slug: "oxidised-chand-jhumkas",
    name: "Oxidised Chand Jhumkas",
    description:
      "Sterling silver jhumkas with a crescent top and a hand-oxidised finish. Light enough for all-day wear at 7.4 grams the pair. Hooks are solid silver, not plated.",
    store: "nursilver",
    category: JEWELLERY,
    price: 6900,
    imageCount: 4,
    createdAt: "2026-12-08T06:00:00.000Z",
    stockOnHand: 14,
    badge: "NEW",
  },
  {
    slug: "stacking-band-ring-trio",
    name: "Stacking Band Ring — Trio",
    description:
      "Three slim sterling bands: one plain, one hammered, one twisted. Wear them together or apart.",
    store: "nursilver",
    category: JEWELLERY,
    price: 4200,
    imageCount: 2,
    createdAt: "2026-11-05T06:00:00.000Z",
    options: { Size: ["12", "14", "16", "18"] },
    stockPerVariant: 5,
  },
  {
    slug: "curb-chain-necklace",
    name: "Curb Chain Necklace — 18in",
    description:
      "A solid sterling curb chain with a lobster clasp. Substantial without being heavy. Comes in a cotton pouch.",
    store: "nursilver",
    category: JEWELLERY,
    price: 8750,
    imageCount: 3,
    createdAt: "2026-07-19T06:00:00.000Z",
    stockOnHand: 0,
  },
  {
    slug: "felt-desk-mat-xl",
    name: "Wool Felt Desk Mat — XL",
    description:
      "900 × 400mm of 5mm merino wool felt with a cork backing. Soaks up keyboard noise and stops your mouse skating. Spot clean only.",
    store: "deskmatco",
    category: TECH,
    price: 3950,
    compareAtPrice: 4750,
    imageCount: 3,
    createdAt: "2026-11-22T06:00:00.000Z",
    options: { Colour: ["Charcoal", "Sand", "Forest"] },
    stockPerVariant: 15,
    badge: "TRENDING",
  },
  {
    slug: "coiled-usb-c-cable",
    name: "Coiled USB-C Cable",
    description:
      "Double-sleeved, aviator-connector coiled cable in a 1.2m relaxed length. USB-C to USB-C, rated for 100W and USB 2.0 data.",
    store: "deskmatco",
    category: TECH,
    price: 2850,
    imageCount: 2,
    createdAt: "2026-10-11T06:00:00.000Z",
    options: { Colour: ["Lime", "Black", "White"] },
    stockPerVariant: 20,
  },
  {
    slug: "aluminium-monitor-riser",
    name: "Aluminium Monitor Riser",
    description:
      "A single-piece anodised aluminium riser, 100mm tall, with a channel underneath for a keyboard. Rated to 20kg.",
    store: "deskmatco",
    category: TECH,
    price: 7200,
    imageCount: 2,
    createdAt: "2026-06-03T06:00:00.000Z",
    stockOnHand: 6,
  },
  {
    slug: "hunza-wool-shawl",
    name: "Hunza Handwoven Wool Shawl",
    description:
      "Woven on a pit loom in Hunza from undyed local wool, then finished with a hand-knotted fringe. Roughly 200 × 70cm and heavy enough for a Gilgit January.\n\nDry clean only.",
    store: "chinarwoolworks",
    category: WINTER,
    price: 12500,
    imageCount: 4,
    createdAt: "2026-10-02T06:00:00.000Z",
    options: { Colour: ["Natural", "Walnut", "Charcoal"] },
    stockPerVariant: 3,
  },
  {
    slug: "embroidered-pheran",
    name: "Embroidered Wool Pheran",
    description:
      "A loose wool pheran with tilla embroidery at the cuffs and neckline. Lined in cotton. Free size, fits up to a UK 16.",
    store: "chinarwoolworks",
    category: WINTER,
    price: 16800,
    compareAtPrice: 19500,
    imageCount: 3,
    createdAt: "2026-11-09T06:00:00.000Z",
    stockOnHand: 4,
  },
  {
    slug: "aseel-date-box",
    name: "Aseel Dates — 1kg Box",
    description:
      "Soft Aseel dates from Khairpur, this season's harvest. Nothing added, no glucose coating. Keep refrigerated once opened.",
    store: "zaiqapantry",
    category: PANTRY,
    price: 1650,
    imageCount: 2,
    createdAt: "2026-12-12T06:00:00.000Z",
    stockOnHand: 40,
    badge: "NEW",
  },
  {
    slug: "cold-pressed-mustard-oil",
    name: "Cold-Pressed Mustard Oil — 500ml",
    description:
      "Wood-pressed in small batches, unfiltered and sharp. Good for achaar, tarka and a winter head massage.",
    store: "zaiqapantry",
    category: PANTRY,
    price: 890,
    imageCount: 2,
    createdAt: "2026-12-14T06:00:00.000Z",
    stockOnHand: 55,
    badge: "NEW",
  },
  {
    slug: "veg-tanned-bifold-wallet",
    name: "Vegetable-Tanned Bifold Wallet",
    description:
      "Four card slots, two note sleeves and no lining to bulk it out. Saddle-stitched by hand with waxed linen thread. The leather will darken where you hold it.",
    store: "bolanleather",
    category: LEATHER,
    price: 5400,
    imageCount: 3,
    createdAt: "2026-11-25T06:00:00.000Z",
    options: { Leather: ["Tan", "Dark Brown", "Black"] },
    stockPerVariant: 8,
    badge: "NEW",
  },
  {
    slug: "leather-weekender-tote",
    name: "Leather Weekender Tote",
    description:
      "A 22-litre tote in 2.5mm full-grain leather with brass hardware and a detachable shoulder strap. Fits a 16-inch laptop with room to spare.",
    store: "bolanleather",
    category: LEATHER,
    price: 18900,
    imageCount: 4,
    createdAt: "2026-12-05T06:00:00.000Z",
    stockOnHand: 5,
  },
  {
    slug: "riso-notebook-a5",
    name: "Risograph Notebook — A5",
    description:
      "A 96-page dot-grid notebook with a two-colour risograph cover printed in Multan. Lay-flat binding, 100gsm paper that takes fountain ink without feathering.",
    store: "meherstationery",
    category: STATIONERY,
    price: 1200,
    imageCount: 3,
    createdAt: "2026-12-10T06:00:00.000Z",
    options: { Cover: ["Lime / Violet", "Pink / Ochre", "Blue / Rust"] },
    stockPerVariant: 25,
    badge: "NEW",
  },
  {
    slug: "urdu-calligraphy-print",
    name: "Urdu Calligraphy Print — A3",
    description:
      "A hand-lettered couplet by Parveen Shakir, printed on 220gsm uncoated stock. Unframed, shipped flat in a rigid mailer.",
    store: "meherstationery",
    category: STATIONERY,
    price: 2400,
    imageCount: 2,
    createdAt: "2026-11-28T06:00:00.000Z",
    stockOnHand: 18,
  },
];

function buildVariants(seed: SeedProduct): ProductVariant[] {
  if (!seed.options) return [];
  const [optionName, values] = Object.entries(seed.options)[0] ?? [];
  if (!optionName || !values) return [];

  return values.map((value, index) => {
    const stock = seed.stockPerVariant ?? 0;
    return {
      id: `var_${seed.slug}_${index}`,
      name: value,
      sku: `${seed.slug.slice(0, 8).toUpperCase()}-${value.toUpperCase().slice(0, 4)}`,
      price: null,
      stockOnHand: stock,
      available: stock > 0,
      options: { [optionName]: value },
    } satisfies ProductVariant;
  });
}

export const mockProducts: ProductDetail[] = seeds.map((seed) => {
  const variants = buildVariants(seed);
  const stockOnHand = variants.length
    ? variants.reduce((total, variant) => total + variant.stockOnHand, 0)
    : (seed.stockOnHand ?? 0);

  return {
    id: `prd_${seed.slug}`,
    slug: seed.slug,
    name: seed.name,
    description: seed.description,
    status: "PUBLISHED",
    source: "MANUAL",
    price: pkr(seed.price),
    compareAtPrice: seed.compareAtPrice ? pkr(seed.compareAtPrice) : null,
    categoryId: seed.category.id,
    categoryName: seed.category.name,
    images: Array.from({ length: seed.imageCount }, (_, index) => ({
      id: `img_${seed.slug}_${index}`,
      url: placeholderProductImage(`${seed.slug}-${index}`),
      alt: `${seed.name} — view ${index + 1}`,
      position: index,
    })),
    variants,
    stockOnHand,
    available: stockOnHand > 0,
    store: storeRef(seed.store),
    createdAt: seed.createdAt,
    updatedAt: seed.createdAt,
  } satisfies ProductDetail;
});

/** Narrows a full product to the compact shape used in grids and rails. */
export function toProductCard(product: ProductDetail): ProductCard {
  const seed = seeds.find((candidate) => candidate.slug === product.slug);
  const primary = product.images[0];
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    imageUrl: primary?.url ?? null,
    imageAlt: primary?.alt ?? product.name,
    store: product.store,
    categoryName: product.categoryName,
    available: product.available,
    badge: seed?.badge,
  };
}

export const mockProductCards: ProductCard[] = mockProducts.map(toProductCard);

export function findMockProduct(slug: string): ProductDetail | undefined {
  return mockProducts.find((product) => product.slug === slug);
}
