import type { Category } from "@marketplace/types";
import { placeholderProductImage } from "./images";

type SeedCategory = { name: string; slug: string };

const seeds: SeedCategory[] = [
  { name: "Clothing", slug: "clothing" },
  { name: "Jewellery", slug: "jewellery" },
  { name: "Home & Ceramics", slug: "home-ceramics" },
  { name: "Tech & Desk", slug: "tech-desk" },
  { name: "Leather Goods", slug: "leather-goods" },
  { name: "Pantry", slug: "pantry" },
  { name: "Stationery", slug: "stationery" },
  { name: "Winterwear", slug: "winterwear" },
];

export const mockCategories: Category[] = seeds.map((seed, index) => ({
  id: `cat_${seed.slug}`,
  name: seed.name,
  slug: seed.slug,
  parentId: null,
  productCount: 0, // Owned by the products module.
  imageUrl: placeholderProductImage(`category-${seed.slug}`, 600 + index),
}));

export function findMockCategory(slug: string): Category | undefined {
  return mockCategories.find((category) => category.slug === slug);
}
