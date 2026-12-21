import type {
  StoreContentLibrary,
  StoreContentPost,
  StoreContentStatus,
} from "@marketplace/types";
import type { ContentPostUpdateInput } from "@marketplace/validation/content";
import { api, withMockFallback } from "./client";
import { mockContentLibrary } from "../mock/content";

/**
 * The seller's content library.
 *
 * Reads fall back to sample data in development so the screen can be designed;
 * writes never do. A fallback that reported a successful save would leave a
 * seller believing their profile had changed when nothing was stored.
 */

export function getLibrary(): Promise<StoreContentLibrary> {
  return withMockFallback(
    "GET /seller/content",
    () => api.request<StoreContentLibrary>("/seller/content"),
    () => mockContentLibrary,
  );
}

export function updatePost(
  id: string,
  input: ContentPostUpdateInput,
): Promise<StoreContentPost> {
  return api.request<StoreContentPost>(
    `/seller/content/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

/** Replaces the whole tag set, in the order given. */
export function setProductTags(
  id: string,
  productIds: string[],
): Promise<StoreContentPost> {
  return api.request<StoreContentPost>(
    `/seller/content/${encodeURIComponent(id)}/products`,
    { method: "PUT", body: JSON.stringify({ productIds }) },
  );
}

export function setVisibility(
  postIds: string[],
  status: StoreContentStatus,
): Promise<{ updated: number }> {
  return api.request<{ updated: number }>("/seller/content/visibility", {
    method: "POST",
    body: JSON.stringify({ postIds, status }),
  });
}

export function reorder(postIds: string[]): Promise<{ updated: number }> {
  return api.request<{ updated: number }>("/seller/content/order", {
    method: "POST",
    body: JSON.stringify({ postIds }),
  });
}

/**
 * Turns posts into draft products.
 *
 * The drafts arrive without a price, stock or options, because a post does not
 * contain them. The seller fills those in before anything can be published.
 */
export function createDrafts(postIds: string[]): Promise<{
  createdDraftIds: string[];
  skipped: Array<{ postId: string; reason: string }>;
}> {
  return api.request("/seller/content/drafts", {
    method: "POST",
    body: JSON.stringify({ postIds }),
  });
}

export function removePost(id: string): Promise<void> {
  return api.request<void>(`/seller/content/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
