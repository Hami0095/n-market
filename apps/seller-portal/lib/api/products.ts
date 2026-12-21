import type {
  Category,
  ProductDetail,
  ProductStatus,
} from "@marketplace/types";
import type { ProductInput } from "@marketplace/validation/commerce";
import { api, queryString, withMockFallback } from "./client";
import { mockSellerCategories, mockSellerProducts } from "../mock/products";

/**
 * Seller catalogue management.
 *
 * None of these endpoints exist in apps/api yet. See
 * `docs/api/frontend-endpoints.md` for the expected contracts.
 */

export type SellerProductQuery = {
  q?: string;
  status?: ProductStatus | "ALL";
  categoryId?: string;
};

export function listMyProducts(
  query: SellerProductQuery = {},
): Promise<ProductDetail[]> {
  return withMockFallback(
    "GET /seller/products",
    () =>
      api.request<ProductDetail[]>(
        `/seller/products${queryString({
          q: query.q,
          status: query.status === "ALL" ? undefined : query.status,
          categoryId: query.categoryId,
        })}`,
      ),
    () => {
      const needle = query.q?.trim().toLowerCase();
      return mockSellerProducts.filter((product) => {
        if (needle && !product.name.toLowerCase().includes(needle))
          return false;
        if (
          query.status &&
          query.status !== "ALL" &&
          product.status !== query.status
        ) {
          return false;
        }
        if (query.categoryId && product.categoryId !== query.categoryId) {
          return false;
        }
        return true;
      });
    },
  );
}

export function getMyProduct(id: string): Promise<ProductDetail> {
  return withMockFallback(
    "GET /seller/products/:id",
    () =>
      api.request<ProductDetail>(`/seller/products/${encodeURIComponent(id)}`),
    () => {
      const product = mockSellerProducts.find((entry) => entry.id === id);
      if (!product) throw new Error("That product could not be found.");
      return product;
    },
  );
}

export function createProduct(input: ProductInput): Promise<ProductDetail> {
  return api.request<ProductDetail>("/seller/products", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateProduct(
  id: string,
  input: Partial<ProductInput>,
): Promise<ProductDetail> {
  return api.request<ProductDetail>(
    `/seller/products/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export function deleteProduct(id: string): Promise<void> {
  return api.request<void>(`/seller/products/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function setProductStatus(
  id: string,
  status: ProductStatus,
): Promise<ProductDetail> {
  return api.request<ProductDetail>(
    `/seller/products/${encodeURIComponent(id)}/status`,
    { method: "PATCH", body: JSON.stringify({ status }) },
  );
}

export function listCategories(): Promise<Category[]> {
  return withMockFallback(
    "GET /categories",
    () => api.request<Category[]>("/categories"),
    () => mockSellerCategories,
  );
}
