import type {
  Category,
  Paginated,
  ProductCard,
  ProductDetail,
  ProductQuery,
} from "@marketplace/types";
import { mockCategories, findMockCategory } from "../mock/categories";
import {
  findMockProduct,
  mockProductCards,
  mockProducts,
} from "../mock/products";
import {
  api,
  NotImplementedError,
  queryString,
  withMockFallback,
} from "./client";

/**
 * Catalogue API.
 *
 * NONE of these endpoints exist in apps/api yet — the Prisma schema models
 * Product, ProductVariant, ProductImage and Inventory, but no controller is
 * exposed. Expected contracts are documented in
 * `docs/api/frontend-endpoints.md`.
 */

const LIST = "GET /products";
const DETAIL = "GET /products/:slug";
const CATEGORIES = "GET /categories";
const TRENDING = "GET /products/trending";
const RELATED = "GET /products/:slug/related";

export function listProducts(
  query: ProductQuery = {},
): Promise<Paginated<ProductCard>> {
  return withMockFallback(
    LIST,
    () =>
      api.request<Paginated<ProductCard>>(
        `/products${queryString({
          q: query.q,
          category: query.categorySlug,
          store: query.storeUsername,
          minPrice: query.minPrice,
          maxPrice: query.maxPrice,
          sort: query.sort,
          page: query.page,
          pageSize: query.pageSize,
          inStock: query.inStockOnly,
        })}`,
      ),
    () => filterMockProducts(query),
  );
}

export function getProduct(slug: string): Promise<ProductDetail> {
  return withMockFallback(
    DETAIL,
    () => api.request<ProductDetail>(`/products/${encodeURIComponent(slug)}`),
    () => {
      const product = findMockProduct(slug);
      if (!product) throw new NotImplementedError(DETAIL);
      return product;
    },
  );
}

export function listCategories(): Promise<Category[]> {
  return withMockFallback(
    CATEGORIES,
    () => api.request<Category[]>("/categories"),
    () =>
      mockCategories.map((category) => ({
        ...category,
        productCount: mockProducts.filter(
          (product) => product.categoryId === category.id,
        ).length,
      })),
  );
}

export function listTrendingProducts(limit = 8): Promise<ProductCard[]> {
  return withMockFallback(
    TRENDING,
    () =>
      api.request<ProductCard[]>(`/products/trending${queryString({ limit })}`),
    () =>
      mockProductCards
        .filter((product) => product.badge === "TRENDING" || product.available)
        .slice(0, limit),
  );
}

export function listRecentProducts(limit = 8): Promise<ProductCard[]> {
  return withMockFallback(
    LIST,
    () =>
      api
        .request<Paginated<ProductCard>>(
          `/products${queryString({ sort: "NEWEST", pageSize: limit })}`,
        )
        .then((page) => page.items),
    () =>
      [...mockProducts]
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
        .slice(0, limit)
        .map(
          (product) =>
            mockProductCards.find((card) => card.id === product.id) ??
            mockProductCards[0]!,
        ),
  );
}

export type SearchSuggestions = {
  products: Array<{ id: string; name: string; slug: string; imageUrl: string | null; storeSlug: string }>;
  stores: Array<{ id: string; name: string; slug: string; logoUrl: string | null }>;
  categories: Array<{ id: string; name: string; slug: string }>;
};

export function fetchSuggestions(q: string): Promise<SearchSuggestions> {
  return api.request<SearchSuggestions>(
    `/products/suggest${queryString({ q })}`,
  );
}

export function listRelatedProducts(
  slug: string,
  limit = 4,
): Promise<ProductCard[]> {
  return withMockFallback(
    RELATED,
    () =>
      api.request<ProductCard[]>(
        `/products/${encodeURIComponent(slug)}/related${queryString({ limit })}`,
      ),
    () => {
      const product = findMockProduct(slug);
      if (!product) return [];
      return mockProductCards
        .filter(
          (card) =>
            card.slug !== slug &&
            (card.categoryName === product.categoryName ||
              card.store.username === product.store.username),
        )
        .slice(0, limit);
    },
  );
}

/* ---------------- Local sample-data filtering ---------------- */

/**
 * Mirrors the filtering and sorting the API is expected to perform. Used only
 * by the development fallback — the server remains authoritative for ordering,
 * pricing and availability.
 */
function filterMockProducts(query: ProductQuery): Paginated<ProductCard> {
  const term = query.q?.trim().toLowerCase();
  const category = query.categorySlug
    ? findMockCategory(query.categorySlug)
    : undefined;

  let items = mockProductCards.filter((product) => {
    if (term) {
      const haystack =
        `${product.name} ${product.store.name} ${product.categoryName ?? ""}`.toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    if (category && product.categoryName !== category.name) return false;
    if (query.storeUsername && product.store.username !== query.storeUsername) {
      return false;
    }
    const price = Number(product.price.amount);
    if (query.minPrice !== undefined && price < query.minPrice) return false;
    if (query.maxPrice !== undefined && price > query.maxPrice) return false;
    if (query.inStockOnly && !product.available) return false;
    return true;
  });

  const bySlugCreatedAt = (slug: string) =>
    new Date(findMockProduct(slug)?.createdAt ?? 0).getTime();

  switch (query.sort) {
    case "PRICE_ASC":
      items = [...items].sort(
        (a, b) => Number(a.price.amount) - Number(b.price.amount),
      );
      break;
    case "PRICE_DESC":
      items = [...items].sort(
        (a, b) => Number(b.price.amount) - Number(a.price.amount),
      );
      break;
    case "POPULAR":
      items = [...items].sort(
        (a, b) => Number(Boolean(b.badge)) - Number(Boolean(a.badge)),
      );
      break;
    case "NEWEST":
    default:
      items = [...items].sort(
        (a, b) => bySlugCreatedAt(b.slug) - bySlugCreatedAt(a.slug),
      );
      break;
  }

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 24;
  const start = (page - 1) * pageSize;
  const slice = items.slice(start, start + pageSize);

  return {
    items: slice,
    page,
    pageSize,
    total: items.length,
    hasMore: start + pageSize < items.length,
  };
}
