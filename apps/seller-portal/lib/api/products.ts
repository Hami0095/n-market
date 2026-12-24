import type {
  Category,
  ProductDetail,
  ProductStatus,
} from "@marketplace/types";
import type { ProductInput } from "@marketplace/validation/commerce";
import type { CatalogueProductInput } from "@marketplace/validation/catalogue";
import { api, queryString, withMockFallback } from "./client";
import { mockSellerCategories, mockSellerProducts } from "../mock/products";

export type SellerProductQuery = {
  q?: string;
  status?: ProductStatus | "ALL";
  categoryId?: string;
};

export type DraftVariantForApi = {
  id?: string;
  name: string;
  sku: string;
  stockOnHand: number;
};

/** Maps the flat product form into the backend's variant-based catalogue schema. */
function toCatalogueInput(
  input: ProductInput,
  variants: DraftVariantForApi[],
  imageUrls: string[] = [],
): CatalogueProductInput {
  const backendVariants =
    variants.length > 0
      ? variants.map((v) => ({
          ...(v.id ? { id: v.id } : {}),
          label: v.name,
          sku: v.sku,
          price: input.price,
          stock: v.stockOnHand,
        }))
      : [
          {
            label: "Default",
            // Each store's variants share a unique storeId+sku constraint, so a
            // fixed "DEFAULT" sku would collide on the second product. A UUID
            // fragment is unique per product and passes the sku regex.
            sku: `DEFAULT-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`,
            price: input.price,
            stock: input.stockOnHand,
          },
        ];

  return {
    name: input.name,
    description: input.description || null,
    categoryId: input.categoryId ?? null,
    published: input.status === "PUBLISHED",
    variants: backendVariants,
    images: imageUrls.map((url, position) => ({ url, position })),
  };
}

export function listMyProducts(
  query: SellerProductQuery = {},
): Promise<ProductDetail[]> {
  return withMockFallback(
    "GET /seller/catalogue",
    () =>
      api.request<ProductDetail[]>(
        `/seller/catalogue${queryString({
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
    "GET /seller/catalogue/:id",
    () =>
      api.request<ProductDetail>(
        `/seller/catalogue/${encodeURIComponent(id)}`,
      ),
    () => {
      const product = mockSellerProducts.find((entry) => entry.id === id);
      if (!product) throw new Error("That product could not be found.");
      return product;
    },
  );
}

export function createProduct(
  input: ProductInput,
  variants: DraftVariantForApi[] = [],
  imageUrls: string[] = [],
): Promise<ProductDetail> {
  return api.request<ProductDetail>("/seller/catalogue", {
    method: "POST",
    body: JSON.stringify(toCatalogueInput(input, variants, imageUrls)),
  });
}

export function updateProduct(
  id: string,
  input: Partial<ProductInput>,
  variants: DraftVariantForApi[] = [],
  imageUrls: string[] = [],
): Promise<ProductDetail> {
  return api.request<ProductDetail>(
    `/seller/catalogue/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(
        toCatalogueInput(input as ProductInput, variants, imageUrls),
      ),
    },
  );
}

export function deleteProduct(id: string): Promise<void> {
  return api.request<void>(`/seller/catalogue/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function setProductStatus(
  id: string,
  status: ProductStatus,
): Promise<ProductDetail> {
  return api.request<ProductDetail>(
    `/seller/catalogue/${encodeURIComponent(id)}/published`,
    {
      method: "PATCH",
      body: JSON.stringify({ published: status === "PUBLISHED" }),
    },
  );
}

export function listCategories(): Promise<Category[]> {
  return withMockFallback(
    "GET /categories",
    () => api.request<Category[]>("/categories"),
    () => mockSellerCategories,
  );
}
