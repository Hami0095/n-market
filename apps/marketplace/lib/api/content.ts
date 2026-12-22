import type { PublicContentPost } from "@marketplace/types";
import { api, queryString, withMockFallback } from "./client";
import { mockStoreContent } from "../mock/content";

/**
 * A storefront's content feed.
 *
 * Only posts the seller has chosen to show, with tags for products that are
 * actually purchasable. A store with no content returns an empty list, and the
 * page renders no section at all rather than an empty heading.
 */
export function listStoreContent(
  username: string,
  limit = 24,
): Promise<PublicContentPost[]> {
  return withMockFallback(
    "GET /stores/:username/content",
    () =>
      api.request<PublicContentPost[]>(
        `/stores/${encodeURIComponent(username)}/content${queryString({ limit })}`,
      ),
    () => mockStoreContent(username),
  );
}
