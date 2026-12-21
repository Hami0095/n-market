import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  InstagramAccountState,
  StoreContentKind,
  StoreContentSource,
  StoreContentStatus,
} from "@prisma/client";
import { randomBytes } from "node:crypto";
import type {
  InstagramConnection,
  InstagramPost,
  InstagramSyncResult,
} from "@marketplace/types";
import { SecretCipherService } from "../../common/crypto/secret-cipher.service";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import {
  IMAGE_STORAGE_PROVIDER,
  type ImageStorageProvider,
} from "../../infrastructure/providers/image-storage.interface";
import {
  INSTAGRAM_PROVIDER,
  InstagramAuthError,
  type InstagramProvider,
  type InstagramRemoteMedia,
} from "../../infrastructure/providers/instagram-provider.interface";

/** How long a seller has to finish the Meta consent screen. */
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
/** Refresh a long-lived token once it is inside this window of expiring. */
const REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SYNC_POST_LIMIT = 50;
/** Carousels go deep; this keeps one post from dominating a sync. */
const MAX_IMAGES_PER_POST = 10;

/**
 * The seller's Instagram connection and the sync that fills their content
 * library.
 *
 * Two rules shape everything here.
 *
 * The token is the server's alone: it is encrypted at rest, never returned by
 * an endpoint, never logged, and never sent to the browser. Only this service
 * decrypts it, and only to hand it to the provider.
 *
 * A sync is additive and never publishes. Synced posts land as PENDING, so
 * connecting an account changes nothing a customer can see until the seller
 * chooses what goes on their profile. A caption the seller has rewritten is
 * left alone on re-sync; only Instagram's own copy is refreshed.
 */
@Injectable()
export class InstagramService {
  private readonly logger = new Logger(InstagramService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    @Inject(INSTAGRAM_PROVIDER)
    private readonly instagram: InstagramProvider,
    @Inject(IMAGE_STORAGE_PROVIDER)
    private readonly storage: ImageStorageProvider,
  ) {}

  /* ---------------------------------------------------------------- */
  /* Connection state                                                   */
  /* ---------------------------------------------------------------- */

  async getConnection(storeId: string): Promise<InstagramConnection> {
    if (!this.ready) {
      return {
        status: "NOT_CONNECTED",
        username: null,
        connectedAt: null,
        message:
          "Instagram is not configured on this server yet, so no account can " +
          "be connected.",
      };
    }

    const account = await this.prisma.instagramAccount.findFirst({
      where: { storeId },
      orderBy: { createdAt: "desc" },
    });
    if (!account) {
      return {
        status: "NOT_CONNECTED",
        username: null,
        connectedAt: null,
        message: "Connect your account to bring your posts in.",
      };
    }

    // An expiry that has quietly passed is reported as EXPIRED even if the
    // stored state still says CONNECTED, so the portal never shows a working
    // connection that the next API call would reject.
    const expired =
      account.state === InstagramAccountState.EXPIRED ||
      (account.expiresAt !== null && account.expiresAt <= new Date());

    if (expired) {
      return {
        status: "EXPIRED",
        username: account.username,
        connectedAt: account.createdAt.toISOString(),
        message:
          account.stateMessage ??
          "Instagram's permission has expired. Reconnect to keep importing.",
      };
    }
    if (
      account.state === InstagramAccountState.REVOKED ||
      account.state === InstagramAccountState.ERROR
    ) {
      return {
        status: "ERROR",
        username: account.username,
        connectedAt: account.createdAt.toISOString(),
        message:
          account.stateMessage ??
          "Instagram declined the last request. Reconnect to continue.",
      };
    }

    return {
      status: "CONNECTED",
      username: account.username,
      connectedAt: account.createdAt.toISOString(),
      message: null,
    };
  }

  /* ---------------------------------------------------------------- */
  /* OAuth                                                              */
  /* ---------------------------------------------------------------- */

  /**
   * Starts the flow and returns the URL to send the seller to.
   *
   * The `state` is stored server-side rather than in a cookie, so the callback
   * can prove the redirect belongs to a flow this server began, for this
   * store, and has not been replayed.
   */
  async beginConnection(storeId: string, initiatedBy: string) {
    this.assertReady();

    const state = randomBytes(32).toString("base64url");
    await this.prisma.instagramOAuthState.create({
      data: {
        state,
        storeId,
        initiatedBy,
        expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
      },
    });

    return { authorizationUrl: this.instagram.buildAuthorizationUrl(state) };
  }

  /**
   * Finishes the flow.
   *
   * The state row is consumed inside a transaction before the code is used, so
   * two deliveries of the same callback cannot both mint a connection.
   */
  async completeConnection(state: string, code: string) {
    this.assertReady();

    const pending = await this.prisma.$transaction(async (transaction) => {
      const row = await transaction.instagramOAuthState.findUnique({
        where: { state },
      });
      if (!row || row.consumedAt || row.expiresAt <= new Date()) return null;
      await transaction.instagramOAuthState.update({
        where: { state },
        data: { consumedAt: new Date() },
      });
      return row;
    });

    if (!pending) {
      throw new BadRequestException(
        "That Instagram link has expired or was already used. Start again " +
          "from the portal.",
      );
    }

    const grant = await this.instagram.exchangeCode(code);
    const profile = await this.instagram.fetchProfile(grant.accessToken);

    const account = await this.prisma.instagramAccount.upsert({
      where: {
        storeId_instagramUserId: {
          storeId: pending.storeId,
          instagramUserId: grant.instagramUserId,
        },
      },
      create: {
        storeId: pending.storeId,
        instagramUserId: grant.instagramUserId,
        username: profile.username,
        accessTokenEncrypted: this.cipher.encrypt(grant.accessToken),
        scopes: grant.scopes,
        state: InstagramAccountState.CONNECTED,
        stateMessage: null,
        expiresAt: grant.expiresAt,
      },
      update: {
        username: profile.username,
        accessTokenEncrypted: this.cipher.encrypt(grant.accessToken),
        scopes: grant.scopes,
        state: InstagramAccountState.CONNECTED,
        stateMessage: null,
        expiresAt: grant.expiresAt,
      },
      select: { id: true, storeId: true, username: true },
    });

    // Keep the handle on the store in step, so the storefront and the
    // connection cannot disagree about who the seller is on Instagram.
    await this.prisma.store.update({
      where: { id: account.storeId },
      data: { instagramUsername: profile.username },
    });

    this.logger.log(
      `Instagram connected for store ${account.storeId} as @${profile.username}`,
    );
    return { storeId: account.storeId, username: account.username };
  }

  /**
   * Disconnects the account.
   *
   * Content already in the library stays: the seller curated it, and some of it
   * is on their storefront. Deleting it here would silently empty a live page.
   */
  async disconnect(storeId: string) {
    await this.prisma.instagramAccount.deleteMany({ where: { storeId } });
    await this.prisma.instagramOAuthState.deleteMany({
      where: { storeId, consumedAt: null },
    });
    return { success: true as const };
  }

  /* ---------------------------------------------------------------- */
  /* Sync                                                               */
  /* ---------------------------------------------------------------- */

  /**
   * Pulls the seller's recent posts into the content library.
   *
   * Each post is mirrored and written on its own: one unreadable media file
   * costs that post, not the whole sync, and the reason is reported back
   * rather than swallowed.
   */
  async sync(storeId: string): Promise<InstagramSyncResult> {
    const { account, accessToken } = await this.authorize(storeId);

    let fetched: {
      media: InstagramRemoteMedia[];
      skipped: Array<{ externalId: string; reason: string }>;
    };
    try {
      fetched = await this.instagram.fetchMedia(accessToken, SYNC_POST_LIMIT);
    } catch (error) {
      await this.recordFailure(account.id, error);
      throw error;
    }
    const remote = fetched.media;

    const existing = await this.prisma.storeContentPost.findMany({
      where: {
        storeId,
        source: StoreContentSource.INSTAGRAM,
        externalId: { in: remote.map((item) => item.id) },
      },
      select: {
        id: true,
        externalId: true,
        caption: true,
        sourceCaption: true,
        images: { select: { id: true } },
      },
    });
    const byExternalId = new Map(
      existing.map((post) => [post.externalId ?? "", post]),
    );

    // Starts with whatever the provider itself left behind — a video post, or
    // one Instagram described incompletely — so the seller is told about it.
    const skipped: InstagramSyncResult["skipped"] = [...fetched.skipped];
    let created = 0;
    let updated = 0;

    for (const item of remote) {
      const known = byExternalId.get(item.id);
      try {
        if (known) {
          await this.refreshPost(known, item);
          updated += 1;
        } else {
          await this.createPost(storeId, item);
          created += 1;
        }
      } catch (error) {
        skipped.push({
          externalId: item.id,
          reason:
            error instanceof Error
              ? error.message
              : "This post could not be brought in.",
        });
      }
    }

    const syncedAt = new Date();
    await this.prisma.instagramAccount.update({
      where: { id: account.id },
      data: {
        lastSyncedAt: syncedAt,
        state: InstagramAccountState.CONNECTED,
        stateMessage: null,
      },
    });

    return {
      fetched: remote.length + fetched.skipped.length,
      created,
      updated,
      skipped,
      syncedAt: syncedAt.toISOString(),
    };
  }

  /**
   * Posts still available to turn into products.
   *
   * Serves the import picker. `alreadyImported` is read from the product
   * images that carry an Instagram media id, which is the only record of a
   * post having become catalogue.
   */
  async listImportablePosts(storeId: string): Promise<InstagramPost[]> {
    const posts = await this.prisma.storeContentPost.findMany({
      where: { storeId, source: StoreContentSource.INSTAGRAM },
      orderBy: { postedAt: "desc" },
      include: { images: { orderBy: { position: "asc" } } },
    });

    const importedMediaIds = new Set(
      (
        await this.prisma.productImage.findMany({
          where: {
            instagramMediaId: {
              in: posts.map((post) => post.externalId ?? ""),
            },
            product: { storeId },
          },
          select: { instagramMediaId: true },
        })
      )
        .map((image) => image.instagramMediaId)
        .filter((id): id is string => Boolean(id)),
    );

    return posts.map((post) => ({
      id: post.externalId ?? post.id,
      caption: post.caption ?? post.sourceCaption ?? "",
      permalink: post.permalink ?? "",
      mediaUrls: post.images.map((image) => image.url),
      postedAt: post.postedAt.toISOString(),
      alreadyImported: post.externalId
        ? importedMediaIds.has(post.externalId)
        : false,
    }));
  }

  /**
   * Resolves Instagram media ids to the library posts they produced.
   *
   * The import picker works in Instagram's ids because that is what it shows
   * the seller. Anything not in the library is reported back by id rather than
   * dropped, so the screen can say which posts need a sync first.
   */
  async resolveLibraryPostIds(storeId: string, externalIds: string[]) {
    const posts = await this.prisma.storeContentPost.findMany({
      where: {
        storeId,
        source: StoreContentSource.INSTAGRAM,
        externalId: { in: externalIds },
      },
      select: { id: true, externalId: true },
    });
    const found = new Map(
      posts.map((post) => [post.externalId ?? "", post.id] as const),
    );
    return {
      postIds: externalIds
        .map((externalId) => found.get(externalId))
        .filter((id): id is string => Boolean(id)),
      missing: externalIds.filter((externalId) => !found.has(externalId)),
    };
  }

  /* ---------------------------------------------------------------- */
  /* Internals                                                          */
  /* ---------------------------------------------------------------- */

  /** True when both the Meta app and the encryption key are configured. */
  private get ready() {
    return this.instagram.configured && this.cipher.configured;
  }

  private assertReady() {
    if (this.instagram.configured && !this.cipher.configured) {
      // Refusing is the point: without a key the token would be stored in the
      // clear, and a seller cannot undo having handed one over.
      throw new ServiceUnavailableException(
        "This server cannot store Instagram credentials securely yet. Set " +
          "CREDENTIAL_ENCRYPTION_KEY before connecting an account.",
      );
    }
    if (!this.instagram.configured) {
      throw new ServiceUnavailableException(
        "Instagram is not configured on this server yet.",
      );
    }
  }

  /**
   * Returns a usable token, refreshing it when it is close to expiring.
   *
   * A token Meta has rejected marks the connection EXPIRED rather than being
   * retried, so the seller is asked to reconnect instead of watching syncs
   * fail silently.
   */
  private async authorize(storeId: string) {
    this.assertReady();

    const account = await this.prisma.instagramAccount.findFirst({
      where: { storeId },
      orderBy: { createdAt: "desc" },
    });
    if (!account) {
      throw new NotFoundException(
        "Connect Instagram before importing your posts.",
      );
    }
    if (
      account.state === InstagramAccountState.REVOKED ||
      account.state === InstagramAccountState.EXPIRED
    ) {
      throw new BadRequestException(
        account.stateMessage ??
          "Instagram's permission has lapsed. Reconnect to continue.",
      );
    }

    let accessToken = this.cipher.decrypt(account.accessTokenEncrypted);

    const expiringSoon =
      account.expiresAt !== null &&
      account.expiresAt.getTime() - Date.now() < REFRESH_WINDOW_MS;
    if (expiringSoon) {
      try {
        const grant = await this.instagram.refreshToken(accessToken);
        accessToken = grant.accessToken;
        await this.prisma.instagramAccount.update({
          where: { id: account.id },
          data: {
            accessTokenEncrypted: this.cipher.encrypt(grant.accessToken),
            expiresAt: grant.expiresAt,
            state: InstagramAccountState.CONNECTED,
            stateMessage: null,
          },
        });
      } catch (error) {
        await this.recordFailure(account.id, error);
        throw error;
      }
    }

    return { account, accessToken };
  }

  private async recordFailure(accountId: string, error: unknown) {
    const authFailure = error instanceof InstagramAuthError;
    await this.prisma.instagramAccount.update({
      where: { id: accountId },
      data: {
        state: authFailure
          ? InstagramAccountState.EXPIRED
          : InstagramAccountState.ERROR,
        stateMessage: authFailure
          ? "Instagram no longer accepts this connection. Reconnect to " +
            "resume importing."
          : "Instagram did not respond as expected during the last sync.",
      },
    });
  }

  private async createPost(storeId: string, item: InstagramRemoteMedia) {
    const images = await this.mirrorImages(storeId, item);
    if (images.length === 0) {
      throw new Error("None of this post's pictures could be downloaded.");
    }

    await this.prisma.storeContentPost.create({
      data: {
        storeId,
        source: StoreContentSource.INSTAGRAM,
        kind: kindFor(item.kind),
        // PENDING, always: a sync never puts anything on a live storefront.
        status: StoreContentStatus.PENDING,
        sourceCaption: item.caption,
        externalId: item.id,
        permalink: item.permalink,
        postedAt: item.postedAt,
        images: {
          create: images.map((image, index) => ({
            url: image.url,
            storageKey: image.key,
            position: index,
          })),
        },
      },
    });
  }

  /**
   * Updates a post we already hold.
   *
   * Pictures are not re-downloaded: the mirrored copies are already ours, and
   * Instagram does not change a published post's media. Only Instagram's own
   * caption is refreshed, and the seller's rewrite is never touched.
   */
  private async refreshPost(
    known: { id: string; caption: string | null; sourceCaption: string | null },
    item: InstagramRemoteMedia,
  ) {
    if (known.sourceCaption === item.caption) return;
    await this.prisma.storeContentPost.update({
      where: { id: known.id },
      data: { sourceCaption: item.caption },
    });
  }

  /**
   * Copies a post's pictures into our own storage.
   *
   * This is not an optimisation. Instagram's CDN URLs are signed and carry an
   * expiry, so storing the link would give every seller a storefront whose
   * pictures break within days.
   */
  private async mirrorImages(storeId: string, item: InstagramRemoteMedia) {
    const stored: Array<{ url: string; key: string }> = [];
    for (const mediaUrl of item.mediaUrls.slice(0, MAX_IMAGES_PER_POST)) {
      try {
        const file = await this.instagram.downloadMedia(mediaUrl);
        const { key } = await this.storage.upload(
          storeId,
          file.bytes,
          file.contentType,
          "store-content",
        );
        stored.push({ url: this.storage.getPublicUrl(key), key });
      } catch (error) {
        // One unreadable file should not cost the rest of the carousel.
        this.logger.warn(
          `Skipped a picture from Instagram post ${item.id}: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      }
    }
    return stored;
  }
}

function kindFor(kind: InstagramRemoteMedia["kind"]): StoreContentKind {
  return kind === "CAROUSEL"
    ? StoreContentKind.CAROUSEL
    : StoreContentKind.IMAGE;
}
