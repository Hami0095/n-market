import {
  PrismaClient,
  Prisma,
  StoreContentKind,
  StoreContentSource,
  StoreContentStatus,
  StoreTheme,
} from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Development seed.
 *
 * Fills an empty database with enough of a marketplace to work on: sellers with
 * themes and contact details, a category tree, and products that have a price,
 * stock and a picture. Without it every surface renders its empty state and
 * nothing can be judged.
 *
 * Three rules this follows.
 *
 * **It is fiction, and says so.** Every seller here is invented. The images are
 * deterministic stock photos from picsum.photos keyed by slug — real pictures at
 * real aspect ratios, so layout can be judged, but not product photography. The
 * `storageKey` on each image is left null, because nothing was uploaded.
 *
 * **It is idempotent.** Everything is keyed on a natural identifier — a slug, a
 * SKU, an email — and upserted. Running it twice changes nothing, so it is safe
 * against a database that already holds some of this.
 *
 * **It never touches anything it did not create.** It writes no orders, no
 * carts and no follows, and it leaves existing rows alone. A real seller who
 * signed up on this database is unaffected.
 *
 * The content posts it writes are `source: UPLOAD`, never `INSTAGRAM`, and no
 * `InstagramAccount` row is created. A seeded post must not look like something
 * a seller's real account produced, and no shop here is going to show as
 * connected when it is not.
 */

const IMAGE_HOST = "https://picsum.photos/seed";
const productImage = (seed: string, size = 900) =>
  `${IMAGE_HOST}/${encodeURIComponent(`p-${seed}`)}/${size}/${Math.round(size * 1.25)}`;
const storeLogo = (seed: string) =>
  `${IMAGE_HOST}/${encodeURIComponent(`logo-${seed}`)}/200/200`;
/** Wide, because it renders as a banner across the top of the seller's page. */
const storeCover = (seed: string) =>
  `${IMAGE_HOST}/${encodeURIComponent(`cover-${seed}`)}/1600/600`;

const CATEGORIES = [
  // ── Women's ──────────────────────────────────────────────────────────────
  { name: "Women's Fashion", slug: "womens-fashion" },
  { name: "Unstitched & Lawn", slug: "unstitched-lawn" },
  { name: "Pret & Ready-to-Wear", slug: "pret-ready-to-wear" },
  { name: "Eastern Formals & Bridal", slug: "eastern-formals-bridal" },
  { name: "Abayas & Modest Wear", slug: "abayas-modest-wear" },
  { name: "Winterwear", slug: "winterwear" },
  // ── Men's ─────────────────────────────────────────────────────────────────
  { name: "Men's Fashion", slug: "mens-fashion" },
  { name: "Men's Shalwar Kameez", slug: "mens-shalwar-kameez" },
  // ── Kids ──────────────────────────────────────────────────────────────────
  { name: "Kids & Baby", slug: "kids-baby" },
  // ── Shoes ────────────────────────────────────────────────────────────────
  { name: "Footwear", slug: "footwear" },
  { name: "Khussa & Traditional Shoes", slug: "khussa-traditional-shoes" },
  // ── Accessories ──────────────────────────────────────────────────────────
  { name: "Accessories", slug: "accessories" },
  { name: "Bags & Handbags", slug: "bags-handbags" },
  { name: "Jewellery", slug: "jewellery" },
  { name: "Watches", slug: "watches" },
  { name: "Sunglasses & Eyewear", slug: "sunglasses-eyewear" },
  // ── Beauty & Wellness ────────────────────────────────────────────────────
  { name: "Beauty & Skincare", slug: "beauty-skincare" },
  { name: "Fragrances & Attar", slug: "fragrances-attar" },
  { name: "Hair Care", slug: "hair-care" },
  // ── Sports & Fitness ─────────────────────────────────────────────────────
  { name: "Sports & Fitness", slug: "sports-fitness" },
  // ── Designers ────────────────────────────────────────────────────────────
  { name: "Designer Collections", slug: "designer-collections" },
  { name: "Leather Goods", slug: "leather-goods" },
  // ── Home & Lifestyle ─────────────────────────────────────────────────────
  { name: "Home Decor", slug: "home-decor" },
  { name: "Home & Ceramics", slug: "home-ceramics" },
  { name: "Candles & Lifestyle", slug: "candles-lifestyle" },
  { name: "Gifting & Gift Sets", slug: "gifting-gift-sets" },
  // ── Food & Pantry ─────────────────────────────────────────────────────────
  { name: "Pantry & Food", slug: "pantry" },
  { name: "Handmade & Artisan Food", slug: "handmade-artisan-food" },
  // ── Art & Stationery ─────────────────────────────────────────────────────
  { name: "Art & Prints", slug: "art-prints" },
  { name: "Stationery", slug: "stationery" },
  // ── Tech ──────────────────────────────────────────────────────────────────
  { name: "Tech & Desk", slug: "tech-desk" },
  // ── Legacy slugs kept for seeded products already filed under them ────────
  { name: "Clothing", slug: "clothing" },
] as const;

type SeedProduct = {
  name: string;
  slug: string;
  category: string;
  description: string;
  /** Rupees. Written to Decimal(12,2), never to a float. */
  price: number;
  stock: number;
  variants?: Array<{
    suffix: string;
    attributes: Record<string, string>;
    /** Overrides the product price, for a size that really does cost more. */
    price?: number;
  }>;
};

type SeedStore = {
  name: string;
  slug: string;
  bio: string;
  instagram: string;
  theme: StoreTheme;
  primary: string;
  secondary: string;
  phone: string;
  email: string;
  /** Marks the seller profile verified, as an admin would. */
  verified?: boolean;
  products: SeedProduct[];
};

/**
 * Sample sellers. Names, cities, phone formats and the way each shop describes
 * itself are written to match how small Pakistani Instagram businesses actually
 * present themselves — which is the point of seeding at all.
 */
const STORES: SeedStore[] = [
  {
    name: "Sana Threadworks",
    slug: "sanathreadworks",
    bio: "Hand-block printed lawn and cotton separates, cut and stitched in Lahore. Small batches, restocked every three weeks.",
    instagram: "sanathreadworks",
    theme: StoreTheme.CLASSIC,
    primary: "#8A5A3B",
    secondary: "#E8DCC8",
    phone: "03214567890",
    email: "orders@sanathreadworks.pk",
    verified: true,
    products: [
      {
        name: "Block-print lawn kurta",
        slug: "block-print-lawn-kurta",
        category: "clothing",
        description:
          "Hand-block printed on light lawn, with a straight cut and side slits. Prewashed, so it will not shrink after the first wear.",
        price: 4850,
        stock: 12,
        variants: [
          { suffix: "S", attributes: { size: "S" } },
          { suffix: "M", attributes: { size: "M" } },
          { suffix: "L", attributes: { size: "L" } },
        ],
      },
      {
        name: "Cotton wide-leg trousers",
        slug: "cotton-wide-leg-trousers",
        category: "clothing",
        description:
          "Heavyweight cotton with an elasticated back waist. Falls straight from the hip.",
        price: 3200,
        stock: 8,
        variants: [
          { suffix: "M", attributes: { size: "M" } },
          { suffix: "L", attributes: { size: "L" } },
        ],
      },
      {
        name: "Indigo dupatta",
        slug: "indigo-dupatta",
        category: "clothing",
        description:
          "Two and a half metres of hand-dyed indigo cotton, finished with a rolled hem.",
        price: 2400,
        stock: 0,
      },
    ],
  },
  {
    name: "Karachi Kiln",
    slug: "karachikiln",
    bio: "Stoneware mugs, planters and serving bowls thrown by hand in a Korangi studio. Every piece is food-safe and dishwasher friendly.",
    instagram: "karachi.kiln",
    theme: StoreTheme.MINIMAL,
    primary: "#2F3E36",
    secondary: "#F2F0EA",
    phone: "03331234567",
    email: "hello@karachikiln.com",
    verified: true,
    products: [
      {
        name: "Speckled stoneware mug",
        slug: "speckled-stoneware-mug",
        category: "home-ceramics",
        description:
          "300ml, thrown and glazed by hand. No two are identical — the speckle comes from iron in the clay body.",
        price: 1650,
        stock: 24,
      },
      {
        name: "Serving bowl, large",
        slug: "serving-bowl-large",
        category: "home-ceramics",
        description:
          "A wide, shallow bowl for rice or salad. Matte exterior, glossy interior.",
        price: 3900,
        stock: 6,
      },
      {
        name: "Cylinder planter",
        slug: "cylinder-planter",
        category: "home-ceramics",
        description: "Drainage hole and matching saucer. Fits a 4-inch pot.",
        price: 2200,
        stock: 15,
      },
    ],
  },
  {
    name: "Nūr Silver",
    slug: "nursilver",
    bio: "Sterling silver jhumkas, rings and chains. Oxidised finishes, contemporary shapes, made in Islamabad.",
    instagram: "nur.silver",
    theme: StoreTheme.BOLD,
    primary: "#5B2BA8",
    secondary: "#FFE8A3",
    phone: "03005558822",
    email: "studio@nursilver.pk",
    products: [
      {
        name: "Oxidised jhumka",
        slug: "oxidised-jhumka",
        category: "jewellery",
        description:
          "925 silver with a blackened finish that settles into the engraving. Hook fastening.",
        price: 7400,
        stock: 9,
      },
      {
        name: "Stacking band, set of three",
        slug: "stacking-band-set",
        category: "jewellery",
        description: "Plain, hammered and twisted. Sold as a set.",
        price: 5600,
        stock: 11,
        variants: [
          { suffix: "14", attributes: { size: "14" } },
          { suffix: "16", attributes: { size: "16" } },
          { suffix: "18", attributes: { size: "18" } },
        ],
      },
    ],
  },
  {
    name: "Deskmat Co.",
    slug: "deskmatco",
    bio: "Keyboards, desk mats and cable gear for people who care about their setup. Ships from Rawalpindi in 48 hours.",
    instagram: "deskmat.co",
    theme: StoreTheme.MINIMAL,
    primary: "#111111",
    secondary: "#C8F169",
    phone: "03451119900",
    email: "support@deskmat.co",
    products: [
      {
        name: "Stitched desk mat, 900x400",
        slug: "stitched-desk-mat-900x400",
        category: "tech-desk",
        description:
          "4mm rubber base with a stitched edge that will not fray. Rolls flat within an hour.",
        price: 2950,
        stock: 30,
      },
      {
        name: "Braided USB-C cable",
        slug: "braided-usb-c-cable",
        category: "tech-desk",
        description: "1.8m, 100W rated, with a detachable aviator connector.",
        price: 1800,
        stock: 42,
      },
    ],
  },
  {
    name: "Chinar Woolworks",
    slug: "chinarwoolworks",
    bio: "Pure wool shawls and pherans sourced from weavers in Gilgit and Hunza. Winter capsule drops every October.",
    instagram: "chinarwoolworks",
    theme: StoreTheme.CLASSIC,
    primary: "#7A3B2E",
    secondary: "#EFE3D4",
    phone: "03129887766",
    email: "chinar.woolworks@gmail.com",
    products: [
      {
        name: "Handwoven wool shawl",
        slug: "handwoven-wool-shawl",
        category: "winterwear",
        description:
          "Loomed in Hunza from undyed sheep wool. Warm enough for a Gilgit January.",
        price: 9800,
        stock: 4,
      },
      {
        name: "Embroidered pheran",
        slug: "embroidered-pheran",
        category: "winterwear",
        description:
          "Traditional cut with tilla embroidery at the neck and cuffs. Lined.",
        price: 14500,
        stock: 0,
      },
    ],
  },
  {
    name: "Zaiqa Pantry",
    slug: "zaiqapantry",
    bio: "Single-origin Sindhi dates, cold-pressed oils and small-batch chutneys. No preservatives, ever.",
    instagram: "zaiqa.pantry",
    theme: StoreTheme.MINIMAL,
    primary: "#3F5B2B",
    secondary: "#F7F4E8",
    phone: "03337742210",
    email: "orders@zaiqapantry.pk",
    products: [
      {
        name: "Aseel dates, 500g",
        slug: "aseel-dates-500g",
        category: "pantry",
        description:
          "This season's harvest from Khairpur. Soft, not dried out.",
        price: 1250,
        stock: 60,
      },
      {
        name: "Cold-pressed mustard oil",
        slug: "cold-pressed-mustard-oil",
        category: "pantry",
        description: "500ml, pressed in small batches and bottled in glass.",
        price: 980,
        stock: 35,
      },
    ],
  },
  {
    name: "Bolan Leather",
    slug: "bolanleather",
    bio: "Vegetable-tanned wallets, belts and totes. Hand-stitched in Quetta, built to outlast the decade.",
    instagram: "bolan.leather",
    theme: StoreTheme.BOLD,
    primary: "#1C1C1C",
    secondary: "#D9B382",
    phone: "03218844551",
    email: "hello@bolanleather.pk",
    products: [
      {
        name: "Bifold wallet",
        slug: "bifold-wallet",
        category: "leather-goods",
        description:
          "Six card slots and a note compartment. Saddle-stitched with waxed linen thread.",
        price: 4200,
        stock: 18,
      },
      {
        name: "Full-grain belt",
        slug: "full-grain-belt",
        category: "leather-goods",
        description: "35mm, solid brass buckle, five holes.",
        price: 3600,
        stock: 14,
        variants: [
          { suffix: "32", attributes: { waist: "32" } },
          { suffix: "34", attributes: { waist: "34" } },
          { suffix: "36", attributes: { waist: "36" } },
        ],
      },
    ],
  },
  /*
   * The four shops below came from the catalogue seed written on `main`.
   * Carried across rather than dropped in the merge: the products, prices,
   * sizes and colours are somebody else's work and are better than what this
   * file had.
   *
   * Two things did not come across. That seed hashed a real password —
   * `Password123!` — onto every account and printed it; a working credential
   * does not belong in version control, so these accounts are passwordless
   * like the rest, and `prisma/dev-login.ts` is how you get into one. And it
   * bailed out entirely when any store already existed, which meant it did
   * nothing at all against a database that had been seeded once; everything
   * here is upserted instead.
   */
  {
    name: "Karachi Threads",
    slug: "karachi-threads",
    bio: "Curated women's wear inspired by Karachi's vibrant culture — lawn suits, embroidered kameez, and contemporary silhouettes.",
    instagram: "karachi.threads",
    theme: StoreTheme.MINIMAL,
    primary: "#c2410c",
    secondary: "#FDF4EE",
    phone: "03001111111",
    email: "amna@karachi-threads.test",
    products: [
      {
        name: "Floral Lawn Suit",
        slug: "floral-lawn-suit",
        category: "womens-fashion",
        description:
          "A breezy three-piece lawn suit with hand-block floral print. Includes printed dupatta and dyed trouser.",
        price: 3200,
        stock: 55,
        variants: [
          { suffix: "S", attributes: { size: "S" } },
          { suffix: "M", attributes: { size: "M" } },
          { suffix: "L", attributes: { size: "L" } },
          { suffix: "XL", attributes: { size: "XL" }, price: 3400 },
        ],
      },
      {
        name: "Embroidered Chikan Kameez",
        slug: "embroidered-chikan-kameez",
        category: "womens-fashion",
        description:
          "Delicate chikankari embroidery on soft cotton voile. Perfect for formal evenings and eid gatherings.",
        price: 4200,
        stock: 23,
        variants: [
          { suffix: "S", attributes: { size: "S" } },
          { suffix: "M", attributes: { size: "M" } },
          { suffix: "L", attributes: { size: "L" } },
        ],
      },
      {
        name: "Cotton Palazzo Co-Ord Set",
        slug: "cotton-palazzo-coord-set",
        category: "womens-fashion",
        description:
          "Relaxed cotton crop top paired with wide-leg palazzo trousers. Effortlessly chic for summer.",
        price: 2800,
        stock: 63,
        variants: [
          { suffix: "S-SAGE", attributes: { size: "S", colour: "Sage" } },
          { suffix: "M-SAGE", attributes: { size: "M", colour: "Sage" } },
          { suffix: "L-SAGE", attributes: { size: "L", colour: "Sage" } },
          { suffix: "S-ROSE", attributes: { size: "S", colour: "Rose" } },
          { suffix: "M-ROSE", attributes: { size: "M", colour: "Rose" } },
        ],
      },
      {
        name: "Hand-block Printed Dupatta",
        slug: "hand-block-printed-dupatta",
        category: "accessories",
        description:
          "Artisan hand-block printed pure cotton dupatta. Each piece is unique — slight variations are part of its charm.",
        price: 1200,
        stock: 55,
        variants: [
          { suffix: "MULTI", attributes: { colour: "Multicolour" } },
          { suffix: "INDIGO", attributes: { colour: "Indigo" } },
        ],
      },
      {
        name: "Linen Shirt Dress",
        slug: "linen-shirt-dress",
        category: "womens-fashion",
        description:
          "Oversized linen shirt dress with statement buttons. Pairs effortlessly with flats or sneakers.",
        price: 3800,
        stock: 38,
        variants: [
          { suffix: "XS", attributes: { size: "XS" } },
          { suffix: "S", attributes: { size: "S" } },
          { suffix: "M", attributes: { size: "M" } },
          { suffix: "L", attributes: { size: "L" } },
        ],
      },
    ],
  },
  {
    name: "Lahore Luxe",
    slug: "lahore-luxe",
    bio: "Handcrafted accessories from the heart of Lahore. Statement bags, jewellery, and pieces made by master artisans.",
    instagram: "lahore.luxe",
    theme: StoreTheme.MINIMAL,
    primary: "#7c3aed",
    secondary: "#F3EEFF",
    phone: "03212222222",
    email: "hira@lahore-luxe.test",
    products: [
      {
        name: "Handcrafted Leather Tote",
        slug: "handcrafted-leather-tote",
        category: "accessories",
        description:
          "Full-grain leather tote handstitched in Lahore. Spacious interior, brass hardware, and an antique brass zipper pocket.",
        price: 6800,
        stock: 13,
        variants: [
          { suffix: "TAN", attributes: { colour: "Tan" } },
          { suffix: "BLACK", attributes: { colour: "Black" } },
        ],
      },
      {
        name: "Silver Jhumka Earrings",
        slug: "silver-jhumka-earrings",
        category: "accessories",
        description:
          "92.5 sterling silver jhumkas with intricate filigree work and a single freshwater pearl drop.",
        price: 2200,
        stock: 20,
      },
      {
        name: "Kundan Choker Set",
        slug: "kundan-choker-set",
        category: "accessories",
        description:
          "Traditional kundan choker with matching maang tikka and jhumka earrings. Set in gold-plated brass with green onyx stones.",
        price: 4200,
        stock: 11,
        variants: [
          { suffix: "ONYX", attributes: { stone: "Green onyx" } },
          { suffix: "RUBY", attributes: { stone: "Ruby red" } },
        ],
      },
      {
        name: "Ratan Clutch Bag",
        slug: "ratan-clutch-bag",
        category: "accessories",
        description:
          "Hand-woven ratan clutch with a silk lining and magnetic clasp. Light and perfect for weddings.",
        price: 1800,
        stock: 27,
        variants: [
          { suffix: "NATURAL", attributes: { colour: "Natural" } },
          { suffix: "BLACK", attributes: { colour: "Black" } },
        ],
      },
      {
        name: "Oxidised Cuff Bracelet",
        slug: "oxidised-cuff-bracelet",
        category: "accessories",
        description:
          "Bold oxidised silver cuff with traditional Mughal-era engravings. One size, adjustable.",
        price: 950,
        stock: 25,
      },
    ],
  },
  {
    name: "Desi Casa",
    slug: "desi-casa",
    bio: "Artisan home decor celebrating Pakistan's rich craft traditions — pottery, block prints, and handmade treasures.",
    instagram: "desi.casa",
    theme: StoreTheme.CLASSIC,
    primary: "#92400e",
    secondary: "#FAF1E6",
    phone: "03333333333",
    email: "zara@desi-casa.test",
    products: [
      {
        name: "Hand-painted Pottery Vase",
        slug: "hand-painted-pottery-vase",
        category: "home-decor",
        description:
          "Wheel-thrown terracotta vase with hand-painted blue and white geometric patterns. Signed by the artisan.",
        price: 1800,
        stock: 16,
        variants: [
          { suffix: "SMALL", attributes: { size: "Small (20cm)" } },
          {
            suffix: "LARGE",
            attributes: { size: "Large (35cm)" },
            price: 3200,
          },
        ],
      },
      {
        name: "Ralli Patchwork Cushion Cover",
        slug: "ralli-patchwork-cushion-cover",
        category: "home-decor",
        description:
          "Traditional Sindhi ralli patchwork cushion cover made from upcycled fabrics. 45x45cm, zip closure.",
        price: 1100,
        stock: 32,
        variants: [
          { suffix: "RED", attributes: { colour: "Red and gold" } },
          { suffix: "BLUE", attributes: { colour: "Blue and white" } },
        ],
      },
      {
        name: "Camel Bone Mirror Frame",
        slug: "camel-bone-mirror-frame",
        category: "home-decor",
        description:
          "Intricate camel bone inlay frame with a bevelled mirror. A statement piece for any room. 40x50cm.",
        price: 4500,
        stock: 5,
      },
      {
        name: "Block Print Table Runner",
        slug: "block-print-table-runner",
        category: "home-decor",
        description:
          "Cotton table runner with hand-block printed indigo floral motifs. 40x150cm. Machine washable.",
        price: 1400,
        stock: 38,
        variants: [
          { suffix: "INDIGO", attributes: { colour: "Indigo" } },
          { suffix: "TERRACOTTA", attributes: { colour: "Terracotta" } },
        ],
      },
      {
        name: "Mango Wood Serving Board",
        slug: "mango-wood-serving-board",
        category: "home-decor",
        description:
          "Live-edge mango wood charcuterie and serving board. Each piece has a unique grain. Food safe, oiled finish.",
        price: 1800,
        stock: 16,
        variants: [
          { suffix: "SMALL", attributes: { size: "Small" } },
          { suffix: "LARGE", attributes: { size: "Large" }, price: 2200 },
        ],
      },
    ],
  },
  {
    name: "Sole Society",
    slug: "sole-society",
    bio: "Traditional and contemporary Pakistani footwear. Khussa, mojari, and leather sandals crafted by master cobblers.",
    instagram: "sole.society",
    theme: StoreTheme.MINIMAL,
    primary: "#1d4ed8",
    secondary: "#EAF0FF",
    phone: "03444444444",
    email: "farhan@sole-society.test",
    products: [
      {
        name: "Embroidered Khussa",
        slug: "embroidered-khussa",
        category: "footwear",
        description:
          "Handstitched leather khussa with silk thread embroidery. Traditional Punjabi craftsmanship for modern feet.",
        price: 2800,
        stock: 40,
        variants: [
          { suffix: "37", attributes: { size: "37" } },
          { suffix: "38", attributes: { size: "38" } },
          { suffix: "39", attributes: { size: "39" } },
          { suffix: "40", attributes: { size: "40" } },
          { suffix: "41", attributes: { size: "41" } },
        ],
      },
      {
        name: "Kolhapuri Sandal",
        slug: "kolhapuri-sandal",
        category: "footwear",
        description:
          "Hand-stitched leather Kolhapuri sandals with a traditional toe-ring fastening. Durable and breathable.",
        price: 1600,
        stock: 43,
        variants: [
          { suffix: "37", attributes: { size: "37" } },
          { suffix: "38", attributes: { size: "38" } },
          { suffix: "39", attributes: { size: "39" } },
          { suffix: "40", attributes: { size: "40" } },
        ],
      },
      {
        name: "Leather Mojari",
        slug: "leather-mojari",
        category: "footwear",
        description:
          "Classic pointed-toe mojari in vegetable-tanned leather. Lightweight with a padded insole for all-day comfort.",
        price: 3200,
        stock: 35,
        variants: [
          { suffix: "39-BROWN", attributes: { size: "39", colour: "Brown" } },
          { suffix: "40-BROWN", attributes: { size: "40", colour: "Brown" } },
          { suffix: "41-BROWN", attributes: { size: "41", colour: "Brown" } },
          { suffix: "39-BLACK", attributes: { size: "39", colour: "Black" } },
          { suffix: "40-BLACK", attributes: { size: "40", colour: "Black" } },
        ],
      },
    ],
  },
  {
    name: "Meher Stationery",
    slug: "meherstationery",
    bio: "Risograph notebooks, Urdu calligraphy prints and desk accessories designed in Multan.",
    instagram: "meher.stationery",
    theme: StoreTheme.BOLD,
    primary: "#C2185B",
    secondary: "#FFF0F5",
    phone: "03061234789",
    email: "meher.stationery@gmail.com",
    products: [
      {
        name: "Risograph notebook, A5",
        slug: "risograph-notebook-a5",
        category: "stationery",
        description:
          "96 pages of 100gsm paper, risograph cover in two colours. Lies flat.",
        price: 850,
        stock: 50,
      },
      {
        name: "Urdu calligraphy print",
        slug: "urdu-calligraphy-print",
        category: "stationery",
        description: "A3, printed on 250gsm matte stock. Unframed.",
        price: 1500,
        stock: 22,
      },
    ],
  },
];

async function seedCategories(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const category of CATEGORIES) {
    const row = await prisma.category.upsert({
      where: { slug: category.slug },
      create: { name: category.name, slug: category.slug },
      update: { name: category.name },
      select: { id: true },
    });
    ids.set(category.slug, row.id);
  }
  return ids;
}

/**
 * The seller behind one shop.
 *
 * `passwordHash` is deliberately null: these accounts cannot be signed into.
 * Seeding a known password would put a working credential in version control.
 */
async function seedSeller(store: SeedStore): Promise<string> {
  const existing = await prisma.userContact.findUnique({
    where: { type_value: { type: "EMAIL", value: store.email } },
    select: { userId: true },
  });

  const userId =
    existing?.userId ??
    (
      await prisma.user.create({
        data: {
          role: ["SELLER"],
          passwordHash: null,
          contacts: {
            create: {
              type: "EMAIL",
              value: store.email,
              isPrimary: true,
              verifiedAt: new Date(),
            },
          },
        },
        select: { id: true },
      })
    ).id;

  const profile = await prisma.sellerProfile.upsert({
    where: { userId },
    create: {
      userId,
      displayName: store.name,
      verified: store.verified ?? false,
    },
    update: { displayName: store.name, verified: store.verified ?? false },
    select: { id: true },
  });

  return profile.id;
}

async function seedStore(store: SeedStore, categories: Map<string, string>) {
  const sellerId = await seedSeller(store);

  const row = await prisma.store.upsert({
    where: { slug: store.slug },
    create: {
      sellerId,
      name: store.name,
      slug: store.slug,
      bio: store.bio,
      logoUrl: storeLogo(store.slug),
      coverImageUrl: storeCover(store.slug),
      primaryColor: store.primary,
      secondaryColor: store.secondary,
      theme: store.theme,
      instagramUsername: store.instagram,
      contactEmail: store.email,
      contactPhone: store.phone,
      active: true,
    },
    update: {
      name: store.name,
      bio: store.bio,
      logoUrl: storeLogo(store.slug),
      coverImageUrl: storeCover(store.slug),
      primaryColor: store.primary,
      secondaryColor: store.secondary,
      theme: store.theme,
      instagramUsername: store.instagram,
      contactEmail: store.email,
      contactPhone: store.phone,
    },
    select: { id: true },
  });

  for (const product of store.products) {
    await seedProduct(row.id, store.slug, product, categories);
  }

  return row.id;
}

async function seedProduct(
  storeId: string,
  storeSlug: string,
  product: SeedProduct,
  categories: Map<string, string>,
) {
  const categoryId = categories.get(product.category) ?? null;

  const row = await prisma.product.upsert({
    where: { storeId_slug: { storeId, slug: product.slug } },
    create: {
      storeId,
      categoryId,
      name: product.name,
      slug: product.slug,
      description: product.description,
      active: true,
    },
    update: {
      categoryId,
      name: product.name,
      description: product.description,
      active: true,
    },
    select: { id: true },
  });

  // Pictures. Position is the order they appear in; the first is the card
  // image. There is no storageKey because nothing was uploaded — these point at
  // a public placeholder service.
  const urls = [
    productImage(`${storeSlug}-${product.slug}`),
    productImage(`${storeSlug}-${product.slug}-2`),
  ];
  const existingImages = await prisma.productImage.count({
    where: { productId: row.id },
  });
  if (existingImages === 0) {
    await prisma.productImage.createMany({
      data: urls.map((url, position) => ({
        productId: row.id,
        url,
        position,
      })),
    });
  }

  // Variants. A product with no declared variants still gets one, because a
  // price and stock live on the variant, not the product — a product without
  // one cannot be bought and would render as permanently out of stock.
  const variants = product.variants ?? [
    { suffix: "STD", attributes: {} as Record<string, string> },
  ];

  // Stock is divided across the variants rather than repeated, so the seeded
  // total matches what the product claims to hold.
  const per = Math.floor(product.stock / variants.length);
  const remainder = product.stock - per * variants.length;

  for (const [index, variant] of variants.entries()) {
    const sku = `${storeSlug}-${product.slug}-${variant.suffix}`.toUpperCase();
    const quantity = per + (index === 0 ? remainder : 0);

    const variantRow = await prisma.productVariant.upsert({
      where: { storeId_sku: { storeId, sku } },
      create: {
        productId: row.id,
        storeId,
        sku,
        attributes: variant.attributes as Prisma.InputJsonValue,
        price: new Prisma.Decimal(variant.price ?? product.price),
      },
      update: {
        price: new Prisma.Decimal(variant.price ?? product.price),
        attributes: variant.attributes as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    await prisma.inventory.upsert({
      where: { variantId: variantRow.id },
      create: { variantId: variantRow.id, quantity, reserved: 0 },
      update: { quantity },
      select: { variantId: true },
    });
  }
}

/**
 * Posts on a seller's page, and what each one sells.
 *
 * Marked `UPLOAD` because nothing was imported: claiming `INSTAGRAM` would put
 * rows in the library that a re-sync could not account for. Marked `VISIBLE`
 * because the point of seeding is to have something to look at — a real import
 * lands `PENDING` and waits for the seller, which is correct there and useless
 * here.
 *
 * Each post tags the product its pictures are of, so "shop the look" has
 * something real behind it rather than a decorative badge.
 */
async function seedContent(storeId: string, storeSlug: string) {
  const products = await prisma.product.findMany({
    where: { storeId, active: true },
    orderBy: { slug: "asc" },
    select: { id: true, name: true, slug: true },
  });

  for (const [index, product] of products.entries()) {
    const externalId = `seed-${storeSlug}-${product.slug}`;

    const post = await prisma.storeContentPost.upsert({
      where: {
        storeId_source_externalId: {
          storeId,
          source: StoreContentSource.UPLOAD,
          externalId,
        },
      },
      create: {
        storeId,
        source: StoreContentSource.UPLOAD,
        kind: index === 0 ? StoreContentKind.CAROUSEL : StoreContentKind.IMAGE,
        status: StoreContentStatus.VISIBLE,
        headline: product.name,
        caption: `${product.name} — in stock now. Ask us anything before you order.`,
        externalId,
        // Spread backwards from a fixed date so the ordering is stable between
        // runs rather than drifting with the clock.
        postedAt: new Date(Date.UTC(2026, 11, 1 + index, 9, 0, 0)),
        position: index,
      },
      update: {
        status: StoreContentStatus.VISIBLE,
        headline: product.name,
        position: index,
      },
      select: { id: true },
    });

    const existing = await prisma.storeContentImage.count({
      where: { postId: post.id },
    });
    if (existing === 0) {
      const count = index === 0 ? 3 : 1;
      await prisma.storeContentImage.createMany({
        data: Array.from({ length: count }, (_, position) => ({
          postId: post.id,
          url: productImage(`${storeSlug}-content-${index}-${position}`, 1000),
          position,
        })),
      });
    }

    await prisma.storeContentProductTag.upsert({
      where: { postId_productId: { postId: post.id, productId: product.id } },
      create: { postId: post.id, productId: product.id, position: 0 },
      update: {},
      select: { id: true },
    });
  }

  return products.length;
}

async function main() {
  const categories = await seedCategories();
  console.log(`Categories: ${categories.size}`);

  let products = 0;
  let posts = 0;
  for (const store of STORES) {
    const storeId = await seedStore(store, categories);
    const seeded = await seedContent(storeId, store.slug);
    products += store.products.length;
    posts += seeded;
    console.log(
      `  @${store.slug} — ${store.products.length} products, ${seeded} posts`,
    );
  }

  console.log(
    `\nSeeded ${STORES.length} fictional sellers, ${products} products and ${posts} posts.`,
  );
  console.log(
    "Imagery is picsum.photos placeholder stock, not product photography.",
  );
  console.log(
    "These seller accounts have no password and cannot be signed into.",
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
