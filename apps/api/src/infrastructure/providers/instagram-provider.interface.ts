export const INSTAGRAM_PROVIDER = "INSTAGRAM_PROVIDER";

/** A media item as Instagram reports it, before we mirror anything. */
export type InstagramRemoteMedia = {
  id: string;
  kind: "IMAGE" | "CAROUSEL";
  caption: string | null;
  permalink: string;
  postedAt: Date;
  /**
   * Instagram's own CDN URLs, in post order.
   *
   * These are signed and expire within days, so they are only ever used to
   * fetch bytes once. Nothing persists them.
   */
  mediaUrls: string[];
};

/**
 * The seller's own Instagram profile, as Meta returned it.
 *
 * Every field but the id and the username is nullable, because Meta does not
 * guarantee any of them for this integration. `unavailableFields` names the
 * ones it did not return, so a caller can say "Instagram did not give us this"
 * rather than showing an empty box or inventing a value.
 *
 * `profilePictureUrl` is Meta's own URL and is treated like media: fetched
 * once, mirrored, never stored as a link.
 */
export type InstagramProfile = {
  instagramUserId: string;
  username: string;
  /** Instagram's display name, which is not the shop's name. */
  name: string | null;
  /** `Business` or `Media_Creator`, in Meta's own words. */
  accountType: string | null;
  /**
   * Undocumented for Instagram Login — see the provider. Null means Meta did
   * not give us one, never that the seller's bio is empty.
   */
  biography: string | null;
  profilePictureUrl: string | null;
  followersCount: number | null;
  followsCount: number | null;
  mediaCount: number | null;
  /** Requested field names Meta did not return. */
  unavailableFields: string[];
};

export type InstagramTokenGrant = {
  accessToken: string;
  instagramUserId: string;
  /** Null when Meta reports a token without an expiry. */
  expiresAt: Date | null;
  scopes: string[];
};

/**
 * The Instagram boundary.
 *
 * Every call that needs a token takes it as an argument: the provider holds no
 * seller state, so it can be swapped for a fake in tests without a database.
 * Implementations must never log a token or an authorization code.
 */
export interface InstagramProvider {
  /** False when the server has no Meta app credentials configured. */
  readonly configured: boolean;

  /** The URL to send a seller to, carrying the state this server minted. */
  buildAuthorizationUrl(state: string): string;

  /** Exchanges the callback code for a long-lived token. */
  exchangeCode(code: string): Promise<InstagramTokenGrant>;

  /** Extends a long-lived token that is still valid. */
  refreshToken(accessToken: string): Promise<InstagramTokenGrant>;

  fetchProfile(accessToken: string): Promise<InstagramProfile>;

  /**
   * Most recent posts first. `limit` is a ceiling, not a guarantee.
   *
   * Returns what it left behind as well as what it found. A post this platform
   * does not handle — a video or a reel — is reported with a reason rather
   * than disappearing, because a sync that silently drops media is one a
   * seller cannot trust.
   */
  fetchMedia(
    accessToken: string,
    limit: number,
  ): Promise<{
    media: InstagramRemoteMedia[];
    skipped: Array<{ externalId: string; reason: string }>;
  }>;

  /**
   * Downloads one media file.
   *
   * Instagram CDN links expire, so a stored link is a broken picture within
   * days. Media is mirrored into our own storage at sync time instead.
   */
  downloadMedia(url: string): Promise<{
    bytes: Uint8Array;
    contentType: string;
  }>;
}

/** Raised when Meta rejects a token; the caller marks the connection EXPIRED. */
export class InstagramAuthError extends Error {}

/** Raised for any other provider failure, including network and rate limits. */
export class InstagramProviderError extends Error {}
