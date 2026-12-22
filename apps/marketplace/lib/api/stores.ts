import type {
  Paginated,
  ProductCard,
  PublicStore,
  StoreCard,
  StorefrontConfig,
} from "@marketplace/types";
import { mockProducts, mockProductCards } from "../mock/products";
import { findMockStore, mockStoreCards, mockStores } from "../mock/stores";
import { mockCategories } from "../mock/categories";
import {
  api,
  NotImplementedError,
  queryString,
  settled,
  withMockFallback,
} from "./client";

/**
 * Storefront API.
 *
 * `GET /stores/:slug` EXISTS in apps/api today, but returns the narrower
 * `PublicStorefront` shape (name, slug, bio, logo, two colours, theme,
 * instagram, products). The richer `PublicStore` used by the storefront
 * experience — cover image, appearance presets, policies, delivery — is not
 * served yet. See `docs/api/frontend-endpoints.md`.
 */

const DETAIL = "GET /stores/:username";
const LIST = "GET /stores";
const STORE_PRODUCTS = "GET /stores/:username/products";

export function getStore(username: string): Promise<PublicStore> {
  return withMockFallback(
    DETAIL,
    () => api.request<PublicStore>(`/stores/${encodeURIComponent(username)}`),
    () => {
      const store = findMockStore(username);
      if (!store) throw new NotImplementedError(DETAIL);
      const products = mockProducts.filter(
        (product) => product.store.username === username,
      );
      const categoryNames = new Set(
        products.map((product) => product.categoryName).filter(Boolean),
      );
      return {
        ...store,
        productCount: products.length,
        categories: mockCategories
          .filter((category) => categoryNames.has(category.name))
          .map((category) => ({
            ...category,
            productCount: products.filter(
              (product) => product.categoryId === category.id,
            ).length,
          })),
      };
    },
  );
}

export function listStores(
  params: { q?: string; page?: number; pageSize?: number } = {},
): Promise<Paginated<StoreCard>> {
  return withMockFallback(
    LIST,
    () => api.request<Paginated<StoreCard>>(`/stores${queryString(params)}`),
    () => {
      const term = params.q?.trim().toLowerCase();
      const items = withProductCounts().filter((store) =>
        term
          ? `${store.name} ${store.username} ${store.bio ?? ""}`
              .toLowerCase()
              .includes(term)
          : true,
      );
      const page = params.page ?? 1;
      const pageSize = params.pageSize ?? 24;
      const start = (page - 1) * pageSize;
      return {
        items: items.slice(start, start + pageSize),
        page,
        pageSize,
        total: items.length,
        hasMore: start + pageSize < items.length,
      };
    },
  );
}

export function listFeaturedStores(limit = 6): Promise<StoreCard[]> {
  return withMockFallback(
    LIST,
    () =>
      api
        .request<Paginated<StoreCard>>(
          `/stores${queryString({ featured: true, pageSize: limit })}`,
        )
        .then((page) => page.items),
    () =>
      withProductCounts()
        .filter((store) => !store.isNew)
        .slice(0, limit),
  );
}

export function listNewStores(limit = 4): Promise<StoreCard[]> {
  return withMockFallback(
    LIST,
    () =>
      api
        .request<Paginated<StoreCard>>(
          `/stores${queryString({ sort: "NEWEST", pageSize: limit })}`,
        )
        .then((page) => page.items),
    () =>
      withProductCounts()
        .filter((store) => store.isNew)
        .slice(0, limit),
  );
}

export function listStoreProducts(
  username: string,
  params: { q?: string; categorySlug?: string } = {},
): Promise<ProductCard[]> {
  return withMockFallback(
    STORE_PRODUCTS,
    () =>
      api.request<ProductCard[]>(
        `/stores/${encodeURIComponent(username)}/products${queryString({
          q: params.q,
          category: params.categorySlug,
        })}`,
      ),
    () => {
      const term = params.q?.trim().toLowerCase();
      const category = params.categorySlug
        ? mockCategories.find((entry) => entry.slug === params.categorySlug)
        : undefined;
      return mockProductCards.filter((product) => {
        if (product.store.username !== username) return false;
        if (term && !product.name.toLowerCase().includes(term)) return false;
        if (category && product.categoryName !== category.name) return false;
        return true;
      });
    },
  );
}

function withProductCounts(): StoreCard[] {
  return mockStoreCards.map((store) => ({
    ...store,
    productCount: mockProducts.filter(
      (product) => product.store.username === store.username,
    ).length,
  }));
}

export { mockStores as _sampleStores };

/**
 * The storefront configuration a seller has published.
 *
 * Returns null when the store has never been published, so the page can fall
 * back to a plain catalogue rather than an empty themed shell. The draft is
 * never served here — this endpoint only ever reads `published*`.
 */
export type FollowStatus = { following: boolean; followerCount: number };

export function getFollowStatus(username: string): Promise<FollowStatus> {
  return api.request<FollowStatus>(`/stores/${encodeURIComponent(username)}/follow`);
}

export function followStore(username: string): Promise<FollowStatus> {
  return api.request<FollowStatus>(`/stores/${encodeURIComponent(username)}/follow`, {
    method: "POST",
  });
}

export function unfollowStore(username: string): Promise<FollowStatus> {
  return api.request<FollowStatus>(`/stores/${encodeURIComponent(username)}/follow`, {
    method: "DELETE",
  });
}

export function listFollowing(): Promise<StoreCard[]> {
  return api.request<StoreCard[]>("/me/following");
}

export function getPublishedStorefront(
  username: string,
): Promise<StorefrontConfig | null> {
  return settled(
    api.request<StorefrontConfig | null>(
      `/storefront/public/${encodeURIComponent(username)}`,
    ),
    null,
    `storefront configuration for @${username}`,
  );
}
