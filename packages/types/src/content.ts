import type { Money } from "./index";

/* ------------------------------------------------------------------ */
/* Store content library                                               */
/* ------------------------------------------------------------------ */

/**
 * Where a content post came from.
 *
 * INSTAGRAM posts are mirrored from the seller's connected account. UPLOAD
 * posts were made in the portal. The source decides what a re-sync may
 * overwrite: a caption the seller has rewritten is never replaced.
 */
export type StoreContentSource = "INSTAGRAM" | "UPLOAD";

/**
 * A content post is pictures, or it is not brought in at all.
 *
 * There is deliberately no "VIDEO". A kind the sync cannot mirror is one every
 * reader has to handle and no writer can ever produce; video posts are skipped
 * at sync time with a reason the seller can see.
 */
export type StoreContentKind = "IMAGE" | "CAROUSEL";

/**
 * Visibility of one post on the storefront.
 *
 * A freshly synced post is PENDING — in the portal, invisible to customers.
 * Connecting Instagram publishes nothing on its own.
 */
export type StoreContentStatus = "PENDING" | "VISIBLE" | "HIDDEN";

export type StoreContentImage = {
  id: string;
  /** Always our own copy; Instagram's signed CDN URLs are never stored. */
  url: string;
  width: number | null;
  height: number | null;
  position: number;
};

/**
 * A product tagged in a post — the link that makes content shoppable.
 *
 * The price is read from the product at request time, never stored on the tag,
 * so a tagged product cannot show a stale price.
 */
export type StoreContentProductTag = {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  /** Null while the product has no priced variant yet. */
  price: Money | null;
  /** False for a draft or sold-out product; such tags are hidden publicly. */
  purchasable: boolean;
};

/** One post as the seller sees it in the portal. */
export type StoreContentPost = {
  id: string;
  source: StoreContentSource;
  kind: StoreContentKind;
  status: StoreContentStatus;
  /** The caption Instagram holds, shown so the seller can compare. */
  sourceCaption: string | null;
  /** The seller's own caption, when they have written one. */
  caption: string | null;
  headline: string | null;
  permalink: string | null;
  postedAt: string;
  position: number;
  images: StoreContentImage[];
  productTags: StoreContentProductTag[];
  updatedAt: string;
};

/** What the content screen needs in one request. */
export type StoreContentLibrary = {
  posts: StoreContentPost[];
  counts: {
    total: number;
    pending: number;
    visible: number;
    hidden: number;
    /** Visible posts with no product tagged — content that cannot be shopped. */
    untagged: number;
  };
  /** Null when Instagram has never been connected for this store. */
  lastSyncedAt: string | null;
};

/** One post as a customer sees it. Pending and hidden posts never appear. */
export type PublicContentPost = {
  id: string;
  headline: string | null;
  caption: string | null;
  permalink: string | null;
  postedAt: string;
  images: StoreContentImage[];
  productTags: StoreContentProductTag[];
};

/** Who made a post, for a feed that spans several creators. */
export type ContentCreatorRef = {
  name: string;
  username: string;
  logoUrl: string | null;
};

/**
 * One post in the cross-creator feed.
 *
 * `followed` is what the feed's ordering is built on, and it is also shown, so
 * a buyer can see *why* something is near the top rather than being quietly
 * reordered. For a signed-out viewer it is always false.
 */
export type FeedContentPost = PublicContentPost & {
  creator: ContentCreatorRef;
  followed: boolean;
};

/**
 * The buyer-facing content feed.
 *
 * `personalised` says plainly whether the order means anything: false for a
 * signed-out viewer, or one who follows nobody, where the feed is simply the
 * most recent posts.
 */
export type ContentFeed = {
  posts: FeedContentPost[];
  personalised: boolean;
  /** How many of the posts came from creators the viewer follows. */
  fromFollowed: number;
};

/* ------------------------------------------------------------------ */
/* Instagram sync                                                      */
/* ------------------------------------------------------------------ */

/**
 * The result of pulling posts from Instagram.
 *
 * Reported honestly: `skipped` carries a reason per post, because a sync that
 * silently drops media is a sync a seller cannot trust.
 */
export type InstagramSyncResult = {
  fetched: number;
  created: number;
  updated: number;
  skipped: Array<{ externalId: string; reason: string }>;
  syncedAt: string;
};
