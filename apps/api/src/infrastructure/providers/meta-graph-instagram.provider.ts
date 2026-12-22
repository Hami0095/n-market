import { Injectable, Logger } from "@nestjs/common";
import {
  InstagramAuthError,
  InstagramProviderError,
  type InstagramProfile,
  type InstagramProvider,
  type InstagramRemoteMedia,
  type InstagramTokenGrant,
} from "./instagram-provider.interface";

/**
 * The Graph version to call.
 *
 * Overridable because Meta retires versions on their own schedule and a
 * version bump should not need a code change. The default is what Meta's
 * current Instagram Login guide shows in its own examples.
 */
const GRAPH_VERSION = process.env.META_GRAPH_VERSION?.trim() || "v27.0";
const AUTHORIZE_URL = "https://www.instagram.com/oauth/authorize";
const TOKEN_URL = "https://api.instagram.com/oauth/access_token";
const GRAPH_URL = `https://graph.instagram.com/${GRAPH_VERSION}`;
/** Read the seller's own profile and media; nothing about their audience. */
const SCOPES = ["instagram_business_basic"];
const REQUEST_TIMEOUT_MS = 15_000;
/** Matches the storage provider's own ceiling, so a download that succeeds
 * here is never rejected on the way to disk. */
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

const ALLOWED_MEDIA_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Profile fields Meta documents for Instagram API with Instagram Login.
 *
 * Taken from Meta's own "Get started" guide for that login type, which is the
 * only per-login field list they publish. `biography` and `website` appear in
 * the generic IG User reference but not here, so they are not requested in the
 * same breath as these — see `fetchProfile`.
 */
const DOCUMENTED_PROFILE_FIELDS = [
  "id",
  "username",
  "name",
  "account_type",
  "profile_picture_url",
  "followers_count",
  "follows_count",
  "media_count",
] as const;

/**
 * Instagram API with Instagram Login, over the Graph API.
 *
 * Only the seller's own profile and media are read. The app secret and every
 * access token stay inside this process: no token is logged, returned in an
 * error message, or placed in a URL that gets recorded.
 *
 * Media bytes are fetched here rather than linked, because Instagram's CDN
 * URLs are signed and carry an expiry — a stored link stops resolving within
 * days.
 */
@Injectable()
export class MetaGraphInstagramProvider implements InstagramProvider {
  private readonly logger = new Logger(MetaGraphInstagramProvider.name);

  get configured() {
    return Boolean(this.appId && this.appSecret && this.redirectUri);
  }

  buildAuthorizationUrl(state: string) {
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set("client_id", this.appId);
    url.searchParams.set("redirect_uri", this.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", SCOPES.join(","));
    url.searchParams.set("state", state);
    return url.toString();
  }

  async exchangeCode(code: string): Promise<InstagramTokenGrant> {
    // The code and secret go in the body, never the query string, so neither
    // reaches an access log or a proxy's history.
    const body = new URLSearchParams({
      client_id: this.appId,
      client_secret: this.appSecret,
      grant_type: "authorization_code",
      redirect_uri: this.redirectUri,
      code,
    });

    const shortLived = await this.post<{
      access_token: string;
      user_id: string | number;
      permissions?: string;
    }>(TOKEN_URL, body, true);

    // A short-lived token lasts an hour. Trade it for the 60-day one straight
    // away, so a seller who connects and walks away stays connected.
    const longLived = await this.get<{
      access_token: string;
      expires_in?: number;
    }>(
      "https://graph.instagram.com/access_token",
      {
        grant_type: "ig_exchange_token",
        client_secret: this.appSecret,
        access_token: shortLived.access_token,
      },
      true,
    );

    return {
      accessToken: longLived.access_token,
      instagramUserId: String(shortLived.user_id),
      expiresAt: expiryFrom(longLived.expires_in),
      scopes: parseScopes(shortLived.permissions),
    };
  }

  async refreshToken(accessToken: string): Promise<InstagramTokenGrant> {
    const refreshed = await this.get<{
      access_token: string;
      expires_in?: number;
    }>(
      "https://graph.instagram.com/refresh_access_token",
      {
        grant_type: "ig_refresh_token",
        access_token: accessToken,
      },
      true,
    );
    const profile = await this.fetchProfile(refreshed.access_token);
    return {
      accessToken: refreshed.access_token,
      instagramUserId: profile.instagramUserId,
      expiresAt: expiryFrom(refreshed.expires_in),
      scopes: SCOPES,
    };
  }

  /**
   * Reads the seller's own profile.
   *
   * Two requests, not one, and that is deliberate. `DOCUMENTED_PROFILE_FIELDS`
   * are the fields Meta's "Instagram API with Instagram Login" guide lists for
   * this node. `biography` is **not** among them — it appears only in the
   * generic IG User reference, whose examples use Facebook Login. Meta has not
   * documented it for this integration either way.
   *
   * Graph rejects the whole request with a 400 when `fields` names something
   * the node does not support, so asking for `biography` alongside the rest
   * would risk losing the username too. It is asked for separately and its
   * failure is tolerated: no bio, recorded as unavailable, everything else
   * intact.
   */
  async fetchProfile(accessToken: string): Promise<InstagramProfile> {
    const profile = await this.get<{
      id: string;
      username: string;
      name?: string;
      account_type?: string;
      profile_picture_url?: string;
      followers_count?: number;
      follows_count?: number;
      media_count?: number;
    }>(
      `${GRAPH_URL}/me`,
      {
        fields: DOCUMENTED_PROFILE_FIELDS.join(","),
        access_token: accessToken,
      },
      true,
    );

    const unavailable: string[] = DOCUMENTED_PROFILE_FIELDS.filter(
      (field) => (profile as Record<string, unknown>)[field] == null,
    );

    const biography = await this.tryFetchBiography(accessToken);
    if (biography === null) unavailable.push("biography");

    return {
      instagramUserId: profile.id,
      username: profile.username,
      name: profile.name ?? null,
      accountType: profile.account_type ?? null,
      biography,
      profilePictureUrl: profile.profile_picture_url ?? null,
      followersCount: profile.followers_count ?? null,
      followsCount: profile.follows_count ?? null,
      mediaCount: profile.media_count ?? null,
      unavailableFields: unavailable,
    };
  }

  /**
   * Asks for the bio, and shrugs if Meta will not give one.
   *
   * Any failure is swallowed on purpose. This field is undocumented for this
   * login type, so a rejection is an expected answer — "not available here" —
   * and must not turn into a failed profile sync.
   */
  private async tryFetchBiography(accessToken: string) {
    try {
      const result = await this.get<{ biography?: string }>(
        `${GRAPH_URL}/me`,
        { fields: "biography", access_token: accessToken },
        true,
      );
      return result.biography?.trim() || null;
    } catch {
      this.logger.log(
        "Instagram did not return a biography for this account; the field is " +
          "not documented for Instagram Login.",
      );
      return null;
    }
  }

  async fetchMedia(accessToken: string, limit: number) {
    const page = await this.get<{
      data?: Array<{
        id: string;
        media_type?: string;
        media_url?: string;
        thumbnail_url?: string;
        caption?: string;
        permalink?: string;
        timestamp?: string;
        children?: {
          data?: Array<{
            media_type?: string;
            media_url?: string;
            thumbnail_url?: string;
          }>;
        };
      }>;
    }>(`${GRAPH_URL}/me/media`, {
      // `thumbnail_url` is deliberately not requested. It only ever describes
      // a video, and a video's still frame is not something to put on a
      // storefront as the seller's own photograph.
      fields:
        "id,media_type,media_url,caption,permalink,timestamp," +
        "children{id,media_type,media_url}",
      limit: String(Math.min(Math.max(limit, 1), 100)),
      access_token: accessToken,
    });

    const media: InstagramRemoteMedia[] = [];
    const skipped: Array<{ externalId: string; reason: string }> = [];

    for (const item of page.data ?? []) {
      // A post without a permalink or timestamp is not something we can show
      // honestly, so it is left out rather than guessed at.
      if (!item.permalink || !item.timestamp) {
        skipped.push({
          externalId: item.id,
          reason: "Instagram did not return a link or a date for that post.",
        });
        continue;
      }

      // Video and reels are not brought in. Taking the thumbnail would put a
      // still frame on a storefront and call it the seller's photography.
      if (isVideo(item.media_type)) {
        skipped.push({
          externalId: item.id,
          reason: "Videos and reels aren't brought in — photo posts only.",
        });
        continue;
      }

      const urls =
        item.media_type === "CAROUSEL_ALBUM"
          ? (item.children?.data ?? [])
              // A carousel can mix photos and video. Only the photos come in,
              // and a carousel of nothing but video is skipped below.
              .filter((child) => !isVideo(child.media_type))
              .map((child) => child.media_url)
              .filter((url): url is string => Boolean(url))
          : [item.media_url].filter((url): url is string => Boolean(url));

      if (urls.length === 0) {
        skipped.push({
          externalId: item.id,
          reason: "That post has no photo this platform can bring in.",
        });
        continue;
      }

      media.push({
        id: item.id,
        kind: item.media_type === "CAROUSEL_ALBUM" ? "CAROUSEL" : "IMAGE",
        caption: item.caption?.trim() || null,
        permalink: item.permalink,
        postedAt: new Date(item.timestamp),
        mediaUrls: urls,
      });
    }
    return { media, skipped };
  }

  async downloadMedia(url: string) {
    // Only Instagram's own CDN. This stops a tampered media URL from turning
    // the sync into a request against an arbitrary host.
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      !/(^|\.)cdninstagram\.com$|(^|\.)fbcdn\.net$/.test(parsed.hostname)
    ) {
      throw new InstagramProviderError("Unexpected media host.");
    }

    const response = await fetch(parsed, {
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new InstagramProviderError(
        `Instagram returned ${response.status} for a media file.`,
      );
    }

    const contentType = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!ALLOWED_MEDIA_TYPES.has(contentType)) {
      throw new InstagramProviderError(
        "That post's media is not a JPEG, PNG or WebP image.",
      );
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_MEDIA_BYTES) {
      throw new InstagramProviderError("That post's media is too large.");
    }
    return { bytes: new Uint8Array(buffer), contentType };
  }

  /* ---------------------------------------------------------------- */

  /**
   * The **Instagram** app ID, not the Meta app ID.
   *
   * These are different numbers and mixing them up is the single most common
   * way this integration fails: Business Login for Instagram authenticates
   * against the Instagram App ID shown under
   * App Dashboard → Instagram → API setup with Instagram login → Business
   * login settings. Passing the Meta app ID from the top of the dashboard gets
   * the authorize call rejected with nothing useful to go on.
   *
   * `INSTAGRAM_APP_ID` is the accurate name and is preferred. `META_APP_ID` is
   * still read, because that is what this server was configured with first.
   */
  private get appId() {
    return (
      process.env.INSTAGRAM_APP_ID?.trim() ||
      process.env.META_APP_ID?.trim() ||
      ""
    );
  }

  private get appSecret() {
    return (
      process.env.INSTAGRAM_APP_SECRET?.trim() ||
      process.env.META_APP_SECRET?.trim() ||
      ""
    );
  }

  private get redirectUri() {
    return process.env.META_REDIRECT_URI?.trim() ?? "";
  }

  private async get<T>(
    url: string,
    params: Record<string, string>,
    single = false,
  ) {
    const target = new URL(url);
    for (const [key, value] of Object.entries(params)) {
      target.searchParams.set(key, value);
    }
    const response = await fetch(target, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    // `target` carries a token, so only the path is ever named in an error.
    return this.read<T>(response, target.pathname, single);
  }

  private async post<T>(url: string, body: URLSearchParams, single = false) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return this.read<T>(response, new URL(url).pathname, single);
  }

  /**
   * `single` says the caller expects one object, so a `{"data":[…]}` wrapper
   * may be unwrapped. Collection endpoints leave it false.
   */
  private async read<T>(
    response: Response,
    path: string,
    single = false,
  ): Promise<T> {
    const text = await response.text();
    if (!response.ok) {
      const message = errorMessageFrom(text);
      this.logger.warn(
        `Instagram ${path} responded ${response.status}: ${message}`,
      );
      if (response.status === 400 || response.status === 401) {
        throw new InstagramAuthError(
          "Instagram rejected the connection. The seller needs to reconnect.",
        );
      }
      throw new InstagramProviderError(
        `Instagram is not responding as expected (${response.status}).`,
      );
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new InstagramProviderError(
        "Instagram returned a response this server could not read.",
      );
    }
    return single ? unwrapSingle<T>(parsed) : (parsed as T);
  }
}

/**
 * Accepts either shape Meta might answer a single-object endpoint with.
 *
 * Meta's own Instagram Login guide documents `GET /me` and the token exchange
 * as returning `{"data": [ { ... } ]}`, while both have historically answered
 * with a flat object — and the documented example is not even valid JSON, so it
 * was hand-written. Rather than bet on one, read both.
 *
 * Only callers that expect a single object ask for this. A collection endpoint
 * must never go through it: `/me/media` legitimately returns `{"data": [...]}`,
 * and a seller with exactly one post would have their list flattened into that
 * post.
 */
function unwrapSingle<T>(parsed: unknown): T {
  if (
    parsed !== null &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { data?: unknown }).data)
  ) {
    const [first] = (parsed as { data: unknown[] }).data;
    if (first !== null && typeof first === "object" && !Array.isArray(first)) {
      return first as T;
    }
  }
  return parsed as T;
}

/** Covers both names Meta has used for moving pictures. */
function isVideo(mediaType: string | undefined) {
  return mediaType === "VIDEO" || mediaType === "REELS";
}

function expiryFrom(expiresInSeconds: number | undefined) {
  if (!expiresInSeconds || expiresInSeconds <= 0) return null;
  return new Date(Date.now() + expiresInSeconds * 1000);
}

function parseScopes(permissions: string | undefined) {
  if (!permissions) return SCOPES;
  const granted = permissions
    .split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
  return granted.length > 0 ? granted : SCOPES;
}

/**
 * Pulls Meta's own message out of an error body.
 *
 * Meta echoes request parameters in some error payloads, so only the message
 * field is read — never the whole body, which can contain the token.
 */
function errorMessageFrom(body: string) {
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: string };
      error_message?: string;
    };
    return parsed.error?.message ?? parsed.error_message ?? "no message";
  } catch {
    return "unreadable error body";
  }
}
