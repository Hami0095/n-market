import type { MetadataRoute } from "next";
import { api } from "../lib/api/client";
import { requestOrigin } from "../lib/request-origin";
import type { Paginated, ProductCard, StoreCard } from "@marketplace/types";

/**
 * The crawl map Google reads.
 *
 * Built per request, not at build time: a store that opened an hour ago is
 * then discoverable without a redeploy, and the origin comes from the request
 * itself rather than from a build-time variable that can be wrong.
 */
export const dynamic = "force-dynamic";

/** How many of each to list. A sitemap is capped at 50,000 URLs by the spec. */
const MAX_STORES = 5000;
const MAX_PRODUCTS = 20000;
const PAGE_SIZE = 100;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await requestOrigin();
  const now = new Date();

  // Pages that exist regardless of catalogue contents. These are listed even
  // when the API is unreachable, so a sitemap is never served empty.
  const staticEntries: MetadataRoute.Sitemap = [
    { url: base, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${base}/products`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/stores`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/categories`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/sell`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/help`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/cookies`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const [stores, products] = await Promise.all([
    collect<StoreCard>("/stores", MAX_STORES),
    collect<ProductCard>("/products", MAX_PRODUCTS),
  ]);

  return [
    ...staticEntries,
    ...stores.map((store) => ({
      url: `${base}/creator/${encodeURIComponent(store.username)}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...products.map((product) => ({
      url: `${base}/product/${encodeURIComponent(product.slug)}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}

/**
 * Pages through a listing endpoint.
 *
 * Calls the API directly rather than through the `lib/api` helpers on purpose.
 * Those fall back to local sample data when `NEXT_PUBLIC_ENABLE_MOCKS` is on,
 * and a sitemap built from sample data would submit invented store handles and
 * product slugs to Google -- every one of them a 404 for a real visitor.
 *
 * A failure returns what was collected so far. A sitemap missing its newest
 * entries is a much smaller problem than a page that 500s and leaves crawlers
 * with no map at all.
 */
async function collect<T>(path: string, max: number): Promise<T[]> {
  const items: T[] = [];
  try {
    for (let page = 1; items.length < max; page++) {
      const result = await api.request<Paginated<T>>(
        `${path}?page=${page}&pageSize=${PAGE_SIZE}`,
      );
      items.push(...result.items);
      if (!result.hasMore || result.items.length === 0) break;
    }
  } catch {
    return items;
  }
  return items.slice(0, max);
}
