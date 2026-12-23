import type {
  CreatorProfile,
  CreatorSummary,
  PublicContentPost,
} from "@marketplace/types";
import { api, queryString, withMockFallback } from "./client";
import { mockCreatorProfile, mockCreatorSummaries } from "../mock/creators";
import { mockStoreContent } from "../mock/content";

/**
 * Public creator profiles.
 *
 * Read-only. Whether the viewer follows a creator is not asked for here — that
 * is `followsApi`, so a signed-out visitor is never made to authenticate to
 * read a public page.
 */

export function getCreator(username: string): Promise<CreatorProfile> {
  return withMockFallback(
    "GET /creators/:username",
    () =>
      api.request<CreatorProfile>(`/creators/${encodeURIComponent(username)}`),
    () => mockCreatorProfile(username),
  );
}

/**
 * Other creators.
 *
 * Not "suggested": nothing here is personalised or ranked, and the UI says so.
 */
export function listCreators(
  limit = 8,
  exclude?: string,
): Promise<CreatorSummary[]> {
  return withMockFallback(
    "GET /creators",
    () =>
      api.request<CreatorSummary[]>(
        `/creators${queryString({ limit, exclude })}`,
      ),
    () => mockCreatorSummaries(exclude).slice(0, limit),
  );
}

/** One post, for its own page. */
export function getCreatorPost(
  username: string,
  postId: string,
): Promise<PublicContentPost> {
  return withMockFallback(
    "GET /stores/:username/content/:postId",
    () =>
      api.request<PublicContentPost>(
        `/stores/${encodeURIComponent(username)}/content/${encodeURIComponent(postId)}`,
      ),
    () => {
      const post = mockStoreContent(username).find(
        (entry) => entry.id === postId,
      );
      if (!post) throw new Error("That post could not be found.");
      return post;
    },
  );
}
