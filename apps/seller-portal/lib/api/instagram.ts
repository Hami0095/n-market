import type {
  InstagramConnection,
  InstagramPost,
  InstagramProfileImport,
  InstagramProfileState,
  InstagramSyncResult,
} from "@marketplace/types";
import { api, withMockFallback } from "./client";
import { mockInstagramPosts } from "../mock/instagram";

/**
 * Instagram integration boundary.
 *
 * Nothing here simulates a successful connection. Meta OAuth is not wired up,
 * and the development fallback deliberately reports NOT_CONNECTED rather than
 * CONNECTED — so the import screen shows the genuine disconnected state with a
 * working Connect button, instead of a fake connected account.
 *
 * The access token never reaches the browser. `beginConnection` asks the
 * server for an authorization URL; the server owns the app secret, the state
 * parameter, the redirect URI and the token for its whole life.
 */

export function beginConnection(): Promise<{ authorizationUrl: string }> {
  // No fallback: there is no honest way to fake the start of an OAuth flow.
  return api.request<{ authorizationUrl: string }>("/instagram/connect", {
    method: "POST",
  });
}

export function getConnection(): Promise<InstagramConnection> {
  return withMockFallback(
    "GET /instagram/connection",
    () => api.request<InstagramConnection>("/instagram/connection"),
    () => ({
      status: "NOT_CONNECTED",
      username: null,
      connectedAt: null,
      message:
        "Instagram is not connected. The platform's Meta integration is not configured yet.",
    }),
  );
}

export function disconnect(): Promise<{ success: true }> {
  return api.request<{ success: true }>("/instagram/connection", {
    method: "DELETE",
  });
}

/**
 * Lists posts available to import.
 *
 * A post carries a caption and media only — never a price, stock count or
 * variants. The import flow must not invent them.
 */
export function listImportablePosts(): Promise<InstagramPost[]> {
  return withMockFallback(
    "GET /instagram/posts",
    () => api.request<InstagramPost[]>("/instagram/posts"),
    // Sample posts exist so the import picker can be designed and reviewed.
    // They are only ever reached with NEXT_PUBLIC_ENABLE_MOCKS=true.
    () => mockInstagramPosts,
  );
}

/**
 * Pulls the seller's recent posts into their content library.
 *
 * No fallback: a sync that reported posts it had not actually fetched would be
 * worse than an error. Everything it brings in arrives hidden from customers —
 * syncing never publishes anything to a storefront.
 */
export function sync(): Promise<InstagramSyncResult> {
  return api.request<InstagramSyncResult>("/instagram/sync", {
    method: "POST",
  });
}

/** Imports the selected posts as DRAFT products requiring seller confirmation. */
export type ImportResult = {
  createdDraftIds: string[];
  skipped: Array<{ postId: string; reason: string }>;
};

export function importPosts(postIds: string[]): Promise<ImportResult> {
  return api.request<ImportResult>("/instagram/import", {
    method: "POST",
    body: JSON.stringify({ postIds }),
  });
}

/* -- Profile ------------------------------------------------------- */

/**
 * The seller's imported Instagram profile, with the connection it came from.
 *
 * The fallback reports nothing imported rather than a sample profile. A made-up
 * bio and photo here would be the one thing in this app a seller might publish
 * to their own storefront believing it came from their account.
 */
export function getProfile(): Promise<InstagramProfileState> {
  return withMockFallback(
    "GET /instagram/profile",
    () => api.request<InstagramProfileState>("/instagram/profile"),
    () => ({
      connection: {
        status: "NOT_CONNECTED",
        username: null,
        connectedAt: null,
        message:
          "Instagram is not connected. The platform's Meta integration is not configured yet.",
      },
      profile: null,
    }),
  );
}

/** Re-reads the profile from Instagram. No fallback, for the same reason. */
export function syncProfile(): Promise<InstagramProfileImport> {
  return api.request<InstagramProfileImport>("/instagram/profile/sync", {
    method: "POST",
  });
}

/**
 * Turns the imported bio or photo on or off for the public page.
 *
 * The server refuses a field Instagram did not return, so the error a seller
 * sees is the real reason rather than a switch that silently does nothing.
 */
export function setProfilePreferences(preferences: {
  useBiography?: boolean;
  usePicture?: boolean;
}): Promise<InstagramProfileImport> {
  return api.request<InstagramProfileImport>("/instagram/profile/preferences", {
    method: "PATCH",
    body: JSON.stringify(preferences),
  });
}
