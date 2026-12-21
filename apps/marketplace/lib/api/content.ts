import type { ContentFeed, PublicContentPost } from "@marketplace/types";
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

/**
 * The buyer-facing feed, across every creator.
 *
 * Posts from creators the buyer follows come first — that is what following
 * does on this platform. The response says whether the order actually means
 * anything, so the UI can label it rather than silently reordering.
 *
 * No fallback. An invented feed would be an invented set of sellers.
 */
export function getFeed(limit = 24): Promise<ContentFeed> {
  return api.request<ContentFeed>(`/content/feed${queryString({ limit })}`);
}
