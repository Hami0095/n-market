import type { InstagramConnection, InstagramPost } from "@marketplace/types";
import { api } from "./client";

/**
 * Instagram integration boundary.
 *
 * Nothing here simulates a successful connection. Meta OAuth is not wired up:
 * `beginConnection` asks the SERVER for an authorization URL, because the
 * client must never hold a Meta app secret or an access token. The access
 * token stays server-side for its whole life — it is never returned to the
 * browser, never placed in client state, and never logged.
 *
 * Until `apps/api` implements these endpoints every call here fails, and the
 * UI shows an honest error with a retry rather than a connected state.
 */

/**
 * Asks the server to start the OAuth flow.
 *
 * Returns the URL to send the seller to. The server owns the state parameter
 * and the redirect URI.
 */
export function beginConnection(): Promise<{ authorizationUrl: string }> {
  return api.request<{ authorizationUrl: string }>("/instagram/connect", {
    method: "POST",
  });
}

/** Reads the current connection as the server sees it. */
export function getConnection(): Promise<InstagramConnection> {
  return api.request<InstagramConnection>("/instagram/connection");
}

export function disconnect(): Promise<{ success: true }> {
  return api.request<{ success: true }>("/instagram/connection", {
    method: "DELETE",
  });
}

/**
 * Lists posts available to import.
 *
 * A post carries a caption and media only. It does not carry a price, stock
 * count or variants, and the import flow must not invent them — the seller
 * supplies those before a draft can be published.
 */
export function listImportablePosts(): Promise<InstagramPost[]> {
  return api.request<InstagramPost[]>("/instagram/posts");
}

/**
 * Imports the selected posts as DRAFT products.
 *
 * Drafts are deliberately incomplete: the seller must confirm title,
 * description, price, stock and variants before publishing.
 */
export function importPosts(postIds: string[]): Promise<{
  createdDraftIds: string[];
  skipped: Array<{ postId: string; reason: string }>;
}> {
  return api.request("/instagram/import", {
    method: "POST",
    body: JSON.stringify({ postIds }),
  });
}
