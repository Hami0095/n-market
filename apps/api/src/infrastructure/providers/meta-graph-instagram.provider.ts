import { createHmac } from "node:crypto";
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
 * current Unified Login guide shows in its own examples.
 */
const GRAPH_VERSION = process.env.META_GRAPH_VERSION?.trim() || "v27.0";
/**
 * Facebook Login for Business, which is what Unified Login authorises through.
 * Meta documents this URL without a version.
 */
const AUTHORIZE_URL = "https://www.facebook.com/dialog/oauth";
const GRAPH_URL = `https://graph.facebook.com/${GRAPH_VERSION}`;
const REQUEST_TIMEOUT_MS = 15_000;
/** Matches the storage provider's own ceiling, so a download that succeeds
 * here is never rejected on the way to disk. */
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

const ALLOWED_MEDIA_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Profile fields on Meta's IG User node.
 *
 * Taken from Meta's IG User reference, whose requirements table lists
 * `instagram_basic` and host `graph.facebook.com` for Unified Login. Unlike the
 * Instagram Login node, `biography` is documented here with a worked example,
 * so the bio no longer has to be asked for separately and hoped for.
 *
 * `account_type` is deliberately absent: it does not exist on this node. Meta
 * enforces the business/creator requirement with an error at authorization
 * instead, so there is nothing to read.
 */
const PROFILE_FIELDS = [
  "id",
  "username",
  "name",
  "biography",
  "profile_picture_url",
  "followers_count",
  "follows_count",
  "media_count",
] as const;

/** Media fields, split so a rejected `caption` does not cost the whole page. */
const MEDIA_FIELDS_WITHOUT_CAPTION =
  "id,media_type,media_url,permalink,timestamp," +
  "children{id,media_type,media_url}";
const MEDIA_FIELDS = `${MEDIA_FIELDS_WITHOUT_CAPTION},caption`;

/**
 * Instagram API with **Unified Login**, over the Graph API.
 *
 * This is the setup Meta recommends for new integrations, and the only one a
 * newly created app can configure — they state plainly that "newly created apps
 * can't set up the Instagram API with Instagram Login". It authorises through
 * Facebook Login for Business against a dashboard *configuration*, so the
 * permissions are chosen there rather than passed as a `scope` parameter.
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
    return Boolean(
      this.appId && this.appSecret && this.redirectUri && this.configId,
    );
  }

  /**
   * Where to send the seller to consent.
   *
   * No `scope`: Unified Login takes its permissions from the configuration
   * named by `config_id`, and Meta tells apps not to send one. `prompt=login`
   * is set so a seller already signed into Facebook is still offered the
   * Instagram option rather than silently continuing as that account.
   *
   * `state` is not in Meta's parameter table for this URL, but it is ordinary
   * OAuth and it is what proves the callback belongs to a flow this server
   * began. It stays.
   */
  buildAuthorizationUrl(state: string) {
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set("client_id", this.appId);
    url.searchParams.set("config_id", this.configId);
    url.searchParams.set("redirect_uri", this.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("prompt", "login");
    url.searchParams.set("state", state);
    return url.toString();
  }

  /**
   * Trades the callback code for a token, then finds the Instagram account.
   *
   * Two things differ from the older Instagram Login flow. The credentials are
   * the **Meta** app ID and secret, not an Instagram-specific pair. And the
   * token is a Business Integration System User token belonging to the client's
   * business portfolio, not to the person who logged in — so `/me` is that
   * system user and says nothing about Instagram. The account has to be looked
   * up separately.
   */
  async exchangeCode(code: string): Promise<InstagramTokenGrant> {
    const token = await this.get<{
      access_token: string;
      expires_in?: number;
      permissions?: string;
    }>(
      `${GRAPH_URL}/oauth/access_token`,
      {
        client_id: this.appId,
        client_secret: this.appSecret,
        code,
      },
      true,
    );

    const account = await this.resolveAccount(token.access_token);

    return {
      accessToken: token.access_token,
      instagramUserId: account.id,
      // Whether it expires depends on the dashboard configuration; Meta's
      // default for server-to-server use is a token that never does. An absent
      // `expires_in` is reported as no expiry rather than guessed at.
      expiresAt: expiryFrom(token.expires_in),
      scopes: parseScopes(token.permissions),
    };
  }

  /**
   * There is no refresh for this kind of token.
   *
   * Unified Login issues an Authorization Code grant only. Renewing a system
   * user token goes through Meta's BISU Token Management API, which needs
   * `business_management` and the client's business id — a much larger surface
   * than this integration asks for, and unnecessary while the configured
   * default never expires.
   *
   * So a token that *has* been configured to expire is not quietly renewed
   * behind the seller's back. They are asked to connect again, which is the
   * honest version of what has happened.
   */
  refreshToken(): Promise<InstagramTokenGrant> {
    throw new InstagramAuthError(
      "This Instagram connection has reached the end of its permission and " +
        "needs to be granted again.",
    );
  }

  /**
   * Finds the Instagram professional account this token can act for.
   *
   * A client can share more than one account and a single token covers them
   * all. This platform ties one store to one account, so the first is taken
   * and recorded by id; the rest are ignored rather than guessed between.
   */
  private async resolveAccount(accessToken: string) {
    const result = await this.get<{
      data?: Array<{ id: string; username?: string }>;
    }>(`${GRAPH_URL}/me/assigned_instagram_accounts`, {
      fields: "id,username",
      access_token: accessToken,
    });

    const account = result.data?.[0];
    if (!account?.id) {
      // Reached when the seller completed consent but shared no Instagram
      // account — a real outcome, and one they can fix, so it is said plainly.
      throw new InstagramProviderError(
        "No Instagram professional account was shared with this app. Check " +
          "that the account is a business or creator account and that it is " +
          "selected during login.",
      );
    }
    return account;
  }

  /**
   * Reads the seller's own profile.
   *
   * One request. `biography` is documented on this node, so it no longer needs
   * the separate tolerated call the Instagram Login flow required. A field Meta
   * leaves out is reported as unavailable rather than filled in.
   */
  async fetchProfile(accessToken: string): Promise<InstagramProfile> {
    const account = await this.resolveAccount(accessToken);

    const profile = await this.get<{
      id: string;
      username?: string;
      name?: string;
      biography?: string;
      profile_picture_url?: string;
      followers_count?: number;
      follows_count?: number;
      media_count?: number;
    }>(
      `${GRAPH_URL}/${encodeURIComponent(account.id)}`,
      {
        fields: PROFILE_FIELDS.join(","),
        access_token: accessToken,
      },
      true,
    );

    const unavailable: string[] = PROFILE_FIELDS.filter(
      (field) => (profile as Record<string, unknown>)[field] == null,
    );

    return {
      instagramUserId: profile.id || account.id,
      username: profile.username ?? account.username ?? "",
      name: profile.name ?? null,
      // Not on this node at all; see PROFILE_FIELDS.
      accountType: null,
      biography: profile.biography?.trim() || null,
      profilePictureUrl: profile.profile_picture_url ?? null,
      followersCount: profile.followers_count ?? null,
      followsCount: profile.follows_count ?? null,
      mediaCount: profile.media_count ?? null,
      unavailableFields: unavailable,
    };
  }

  /**
   * Reads the seller's recent posts.
   *
   * Addressed to the Instagram account id, never `/me`: under Unified Login
   * `/me` is the business integration system user, which has no media.
   *
   * Meta's IG Media reference marks `caption` as available for "Instagram API
   * with Facebook Login only". That note may well be stale — captions are the
   * whole point of a content library — but Graph rejects an entire request when
   * `fields` names something unsupported, so betting on it would cost the
   * seller every post. The page is requested with `caption` and, if that is
   * refused, once more without it. Posts then arrive with no caption and the
   * seller is told, which is far better than an empty library.
   */
  async fetchMedia(accessToken: string, limit: number) {
    const account = await this.resolveAccount(accessToken);
    const path = `${GRAPH_URL}/${encodeURIComponent(account.id)}/media`;
    const params = {
      // `thumbnail_url` is deliberately not requested. It only ever describes
      // a video, and a video's still frame is not something to put on a
      // storefront as the seller's own photograph.
      fields: MEDIA_FIELDS,
      limit: String(Math.min(Math.max(limit, 1), 100)),
      access_token: accessToken,
    };

    type MediaPage = {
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
    };

    const media: InstagramRemoteMedia[] = [];
    const skipped: Array<{ externalId: string; reason: string }> = [];

    let page: MediaPage;
    let captionsAvailable = true;
    try {
      page = await this.get<MediaPage>(path, params);
    } catch (error) {
      if (error instanceof InstagramProviderError) throw error;
      this.logger.log(
        "Instagram refused `caption` on the media edge; retrying without it.",
      );
      captionsAvailable = false;
      page = await this.get<MediaPage>(path, {
        ...params,
        fields: MEDIA_FIELDS_WITHOUT_CAPTION,
      });
    }

    if (!captionsAvailable) {
      skipped.push({
        externalId: "",
        reason:
          "Instagram would not return captions for this account, so posts " +
          "came in without them. You can write your own on each post.",
      });
    }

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
   * The **Meta** app ID, from the top of the App Dashboard.
   *
   * Unified Login authenticates against the Meta app, and Meta says so
   * directly: "Use your Meta app ID and app secret, not your Instagram app ID
   * and secret." The separate Instagram app credentials belong to the older
   * Instagram Login setup, which a newly created app cannot configure at all.
   */
  private get appId() {
    return process.env.META_APP_ID?.trim() ?? "";
  }

  private get appSecret() {
    return process.env.META_APP_SECRET?.trim() ?? "";
  }

  /**
   * The Facebook Login for Business configuration to authorise against.
   *
   * This is where the requested permissions live under Unified Login, which is
   * why no `scope` is sent. Without it there is nothing to log a seller into,
   * so it counts towards `configured` exactly like the secret does.
   */
  private get configId() {
    return process.env.META_LOGIN_CONFIG_ID?.trim() ?? "";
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
    // Proves the call came from this server and not from someone who merely
    // holds the token. Meta rejects token calls without it once an app turns
    // on "require app secret proof", and sending it always costs nothing.
    if (params.access_token) {
      target.searchParams.set(
        "appsecret_proof",
        appSecretProof(params.access_token, this.appSecret),
      );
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

/**
 * HMAC-SHA256 of the access token, keyed with the app secret.
 *
 * The secret itself is never sent — only this proof of holding it.
 */
function appSecretProof(accessToken: string, appSecret: string) {
  return createHmac("sha256", appSecret).update(accessToken).digest("hex");
}

/** Covers both names Meta has used for moving pictures. */
function isVideo(mediaType: string | undefined) {
  return mediaType === "VIDEO" || mediaType === "REELS";
}

function expiryFrom(expiresInSeconds: number | undefined) {
  if (!expiresInSeconds || expiresInSeconds <= 0) return null;
  return new Date(Date.now() + expiresInSeconds * 1000);
}

/**
 * What Meta says it granted.
 *
 * Unified Login's token exchange is not documented as returning the granted
 * permissions, so an empty list means "this server was not told", never "no
 * permissions". The configuration in the App Dashboard is the record of what
 * was asked for.
 */
function parseScopes(permissions: string | undefined) {
  if (!permissions) return [];
  return permissions
    .split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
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
