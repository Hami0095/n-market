import type {
  Category,
  ProductDetail,
  ProductVariant,
} from "@marketplace/types";
import { pkr } from "@marketplace/ui";
import { placeholderProductImage } from "./images";

export const mockSellerCategories: Category[] = [
  {
    id: "cat_clothing",
    name: "Clothing",
    slug: "clothing",
    parentId: null,
    productCount: 4,
    imageUrl: null,
  },
  {
    id: "cat_accessories",
    name: "Accessories",
    slug: "accessories",
    parentId: null,
    productCount: 2,
    imageUrl: null,
  },
];

const STORE = {
  id: "str_sana",
  name: "Sana Threadworks",
  username: "sanathreadworks",
  logoUrl: placeholderProductImage("logo-sana", 200),
};

type Seed = {
  slug: string;
  name: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  status: ProductDetail["status"];
  source: ProductDetail["source"];
  categoryId: string;
  categoryName: string;
  images: number;
  options?: Record<string, string[]>;
  stockPerVariant?: number;
  stockOnHand?: number;
  createdAt: string;
};

const seeds: Seed[] = [
  {
    slug: "block-print-lawn-kurta-sage",
    name: "Block-Print Lawn Kurta — Sage",
    description:
      "A straight-cut lawn kurta hand-block printed in a small Lahore workshop. Side slits, full-length sleeves and a covered placket.",
    price: 4850,
    compareAtPrice: 6200,
    status: "PUBLISHED",
    source: "MANUAL",
    categoryId: "cat_clothing",
    categoryName: "Clothing",
    images: 4,
    options: { Size: ["XS", "S", "M", "L", "XL"] },
    stockPerVariant: 6,
    createdAt: "2026-11-18T06:00:00.000Z",
  },
  {
    slug: "indigo-cotton-shirt-dress",
    name: "Indigo Cotton Shirt Dress",
    description:
      "Mid-weight handloom cotton, dyed with natural indigo. Button-through front, patch pocket and a tie belt you can leave off.",
    price: 7400,
    status: "PUBLISHED",
    source: "MANUAL",
    categoryId: "cat_clothing",
    categoryName: "Clothing",
    images: 3,
    options: { Size: ["S", "M", "L"] },
    stockPerVariant: 4,
    createdAt: "2026-10-28T06:00:00.000Z",
  },
  {
    slug: "gul-e-lala-dupatta",
    name: "Gul-e-Lala Printed Dupatta",
    description:
      "Two and a half metres of soft voile, screen printed with a tulip motif drawn in-house. Finished with a rolled hem.",
    price: 2250,
    status: "PUBLISHED",
    source: "MANUAL",
    categoryId: "cat_accessories",
    categoryName: "Accessories",
    images: 2,
    stockOnHand: 23,
    createdAt: "2026-12-02T06:00:00.000Z",
  },
  {
    slug: "winter-khaddar-shirt",
    name: "Winter Khaddar Shirt",
    description:
      "Brushed khaddar in a relaxed cut, warm enough for a Lahore December without a shawl.",
    price: 5600,
    status: "PUBLISHED",
    source: "MANUAL",
    categoryId: "cat_clothing",
    categoryName: "Clothing",
    images: 3,
    options: { Size: ["S", "M", "L", "XL"] },
    stockPerVariant: 2,
    createdAt: "2026-11-02T06:00:00.000Z",
  },
  {
    slug: "ajrak-stole-draft",
    name: "Ajrak Stole",
    description:
      "Imported from Instagram. Caption read: 'New ajrak stoles are here 🤎 DM to order'.",
    price: 1,
    status: "DRAFT",
    source: "INSTAGRAM_IMPORT",
    categoryId: "cat_accessories",
    categoryName: "Accessories",
    images: 3,
    stockOnHand: 0,
    createdAt: "2026-12-17T06:00:00.000Z",
  },
  {
    slug: "cambric-co-ord-draft",
    name: "Cambric Co-ord Set",
    description:
      "Imported from Instagram. Caption read: 'Restocked! Sizes S to L available ✨'.",
    price: 1,
    status: "DRAFT",
    source: "INSTAGRAM_IMPORT",
    categoryId: "cat_clothing",
    categoryName: "Clothing",
    images: 4,
    stockOnHand: 0,
    createdAt: "2026-12-18T06:00:00.000Z",
  },
];

function buildVariants(seed: Seed): ProductVariant[] {
  if (!seed.options) return [];
  const entry = Object.entries(seed.options)[0];
  if (!entry) return [];
  const [optionName, values] = entry;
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

export const mockSellerProducts: ProductDetail[] = seeds.map((seed) => {
  const variants = buildVariants(seed);
  const stockOnHand = variants.length
    ? variants.reduce((total, variant) => total + variant.stockOnHand, 0)
    : (seed.stockOnHand ?? 0);

  return {
    id: `prd_${seed.slug}`,
    slug: seed.slug,
    name: seed.name,
    description: seed.description,
    status: seed.status,
    source: seed.source,
    price: pkr(seed.price),
    compareAtPrice: seed.compareAtPrice ? pkr(seed.compareAtPrice) : null,
    categoryId: seed.categoryId,
    categoryName: seed.categoryName,
    images: Array.from({ length: seed.images }, (_, index) => ({
      id: `img_${seed.slug}_${index}`,
      url: placeholderProductImage(`${seed.slug}-${index}`),
      alt: `${seed.name} — view ${index + 1}`,
      position: index,
    })),
    variants,
    stockOnHand,
    available: stockOnHand > 0 && seed.status === "PUBLISHED",
    store: STORE,
    createdAt: seed.createdAt,
    updatedAt: seed.createdAt,
  } satisfies ProductDetail;
});
