import type { FollowedStore, StoreFollowState } from "@marketplace/types";
import { api, withMockFallback } from "./client";

/**
 * Following a store.
 *
 * The public count has a fallback so a storefront still renders when the
 * endpoint is unavailable; it falls back to **zero**, never to an invented
 * number. The signed-in state and the writes have no fallback at all — a
 * follow that only appeared to work is worse than one that failed.
 */

export function getFollowerCount(
  username: string,
): Promise<{ followerCount: number }> {
  return withMockFallback(
    "GET /stores/:username/followers",
    () =>
      api.request<{ followerCount: number }>(
        `/stores/${encodeURIComponent(username)}/followers`,
      ),
    () => ({ followerCount: 0 }),
  );
}

export function getFollowState(username: string): Promise<StoreFollowState> {
  return api.request<StoreFollowState>(
    `/stores/${encodeURIComponent(username)}/follow`,
  );
}

export function follow(username: string): Promise<StoreFollowState> {
  return api.request<StoreFollowState>(
    `/stores/${encodeURIComponent(username)}/follow`,
    { method: "POST" },
  );
}

export function unfollow(username: string): Promise<StoreFollowState> {
  return api.request<StoreFollowState>(
    `/stores/${encodeURIComponent(username)}/follow`,
    { method: "DELETE" },
  );
}

export function listFollowing(): Promise<FollowedStore[]> {
  return api.request<FollowedStore[]>("/account/following");
}
