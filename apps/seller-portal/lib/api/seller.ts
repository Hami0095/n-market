import type {
  InstagramConnection,
  PublicStore,
  StoreAppearance,
} from "@marketplace/types";
import { api, withMockFallback } from "./client";
import { mockSellerStore } from "../mock/store";

/**
 * The signed-in seller's own store.
 *
 * `GET /seller/me` and `PATCH /seller/store` EXIST in apps/api, but return the
 * narrower `SellerStore` shape. The richer fields this portal edits — cover
 * image, appearance presets, policies, delivery settings, publish state — are
 * not persisted yet. See `docs/api/frontend-endpoints.md`.
 */

export type SellerStoreView = PublicStore & {
  /** Whether the storefront is visible to customers. */
  published: boolean;
  instagram: InstagramConnection;
};

export function getMyStore(): Promise<SellerStoreView> {
  return withMockFallback(
    "GET /seller/me",
    () => api.request<SellerStoreView>("/seller/me"),
    () => mockSellerStore,
  );
}

export function updateIdentity(input: {
  name: string;
  username: string;
  bio: string | null;
}): Promise<SellerStoreView> {
  return api.request<SellerStoreView>("/seller/store", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateAppearance(
  appearance: StoreAppearance,
): Promise<SellerStoreView> {
  return api.request<SellerStoreView>("/seller/store/appearance", {
    method: "PATCH",
    body: JSON.stringify(appearance),
  });
}

export function updateBusinessInfo(input: Record<string, unknown>) {
  return api.request<SellerStoreView>("/seller/store/business", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/** Publishes or unpublishes the storefront. */
export function setPublished(published: boolean): Promise<SellerStoreView> {
  return api.request<SellerStoreView>("/seller/store/publish", {
    method: "POST",
    body: JSON.stringify({ published }),
  });
}

/**
 * Uploads a store image.
 *
 * Sent as multipart form data so the file never passes through JSON, and the
 * server — not the browser — decides where it is stored.
 */
export function uploadStoreImage(
  kind: "logo" | "cover",
  file: File,
): Promise<SellerStoreView> {
  const body = new FormData();
  body.append("file", file);
  return api.request<SellerStoreView>(`/seller/store/${kind}`, {
    method: "POST",
    body,
  });
}
