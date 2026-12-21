import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, StoreContentStatus } from "@prisma/client";
import type {
  ContentPostUpdateInput,
  ContentProductTagsInput,
  ContentReorderInput,
  ContentToDraftInput,
  ContentVisibilityInput,
} from "@marketplace/validation/content";
import type {
  ContentFeed,
  FeedContentPost,
  Money,
  PublicContentPost,
  StoreContentLibrary,
  StoreContentPost,
  StoreContentProductTag,
} from "@marketplace/types";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

const feedInclude = {
  store: { select: { name: true, slug: true, logoUrl: true } },
} satisfies Prisma.StoreContentPostInclude;

const postInclude = {
  images: { orderBy: { position: "asc" } },
  productTags: {
    orderBy: { position: "asc" },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          active: true,
          images: { orderBy: { position: "asc" }, take: 1 },
          variants: {
            select: {
              price: true,
              inventory: { select: { quantity: true, reserved: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.StoreContentPostInclude;

type PostRow = Prisma.StoreContentPostGetPayload<{
  include: typeof postInclude;
}>;

type FeedRow = Prisma.StoreContentPostGetPayload<{
  include: typeof postInclude & typeof feedInclude;
}>;

/**
 * The seller's content library — the posts on their public profile.
 *
 * Content is not catalogue. A post holds pictures and words and links to
 * products the seller has tagged; price and stock are read from those products
 * at request time and never copied onto the post, so a tile can never show a
 * price the product no longer has.
 *
 * Nothing here publishes by itself. A post is only visible to customers once
 * the seller sets it VISIBLE.
 */
@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---------------------------------------------------------------- */
  /* Seller view                                                        */
  /* ---------------------------------------------------------------- */

  async library(storeId: string): Promise<StoreContentLibrary> {
    const posts = await this.prisma.storeContentPost.findMany({
      where: { storeId },
      orderBy: [{ position: "asc" }, { postedAt: "desc" }],
      include: postInclude,
    });

    const account = await this.prisma.instagramAccount.findFirst({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      select: { lastSyncedAt: true },
    });

    const views = posts.map((post) => toSellerView(post));

    return {
      posts: views,
      counts: {
        total: views.length,
        pending: views.filter((post) => post.status === "PENDING").length,
        visible: views.filter((post) => post.status === "VISIBLE").length,
        hidden: views.filter((post) => post.status === "HIDDEN").length,
        // Visible content with nothing tagged is content a customer cannot
        // shop from — worth surfacing rather than leaving the seller to spot.
        untagged: views.filter(
          (post) => post.status === "VISIBLE" && post.productTags.length === 0,
        ).length,
      },
      lastSyncedAt: account?.lastSyncedAt?.toISOString() ?? null,
    };
  }

  async get(storeId: string, postId: string): Promise<StoreContentPost> {
    const post = await this.prisma.storeContentPost.findFirst({
      where: { id: postId, storeId },
      include: postInclude,
    });
    if (!post) throw new NotFoundException("That post is not in your library.");
    return toSellerView(post);
  }

  async update(
    storeId: string,
    postId: string,
    input: ContentPostUpdateInput,
  ): Promise<StoreContentPost> {
    await this.assertOwned(storeId, postId);
    await this.prisma.storeContentPost.update({
      where: { id: postId },
      data: {
        // `undefined` leaves a field alone; `null` clears it, which falls back
        // to Instagram's own caption rather than to nothing.
        headline: input.headline === undefined ? undefined : input.headline,
        caption: input.caption === undefined ? undefined : input.caption,
        status: input.status ? StoreContentStatus[input.status] : undefined,
      },
    });
    return this.get(storeId, postId);
  }

  /**
   * Replaces the products tagged in a post.
   *
   * Every id is checked against this store before anything is written, so a
   * post can never tag another seller's product — and a bad id in the list
   * fails the whole call rather than being quietly dropped.
   */
  async setProductTags(
    storeId: string,
    postId: string,
    input: ContentProductTagsInput,
  ): Promise<StoreContentPost> {
    await this.assertOwned(storeId, postId);

    if (input.productIds.length > 0) {
      const owned = await this.prisma.product.findMany({
        where: { id: { in: input.productIds }, storeId },
        select: { id: true },
      });
      if (owned.length !== input.productIds.length) {
        throw new BadRequestException(
          "One of those products is not in your catalogue.",
        );
      }
    }

    // Replaced as a set, in one transaction, so the post is never briefly
    // untagged while a customer is looking at it.
    await this.prisma.$transaction([
      this.prisma.storeContentProductTag.deleteMany({ where: { postId } }),
      ...input.productIds.map((productId, index) =>
        this.prisma.storeContentProductTag.create({
          data: { postId, productId, position: index },
        }),
      ),
    ]);

    return this.get(storeId, postId);
  }

  /** Bulk show or hide, for the grid's selection. */
  async setVisibility(storeId: string, input: ContentVisibilityInput) {
    const result = await this.prisma.storeContentPost.updateMany({
      where: { id: { in: input.postIds }, storeId },
      data: { status: StoreContentStatus[input.status] },
    });
    if (result.count === 0) {
      throw new NotFoundException("None of those posts are in your library.");
    }
    return { updated: result.count };
  }

  /**
   * Sets the order of the profile grid.
   *
   * Only the posts named are renumbered; anything left out keeps its place and
   * is ordered by date behind them.
   */
  async reorder(storeId: string, input: ContentReorderInput) {
    const owned = await this.prisma.storeContentPost.findMany({
      where: { id: { in: input.postIds }, storeId },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((post) => post.id));
    if (ownedIds.size !== input.postIds.length) {
      throw new BadRequestException(
        "One of those posts is not in your library.",
      );
    }

    await this.prisma.$transaction(
      input.postIds.map((id, index) =>
        this.prisma.storeContentPost.update({
          where: { id },
          data: { position: index },
        }),
      ),
    );
    return { updated: input.postIds.length };
  }

  /**
   * Removes a post from the library.
   *
   * The mirrored picture files are left in place: an order's item snapshot or
   * a product image may point at the same file, and deleting it would blank a
   * historical record.
   */
  async remove(storeId: string, postId: string): Promise<void> {
    const result = await this.prisma.storeContentPost.deleteMany({
      where: { id: postId, storeId },
    });
    if (result.count === 0) {
      throw new NotFoundException("That post is not in your library.");
    }
  }

  /* ---------------------------------------------------------------- */
  /* Content to catalogue                                               */
  /* ---------------------------------------------------------------- */

  /**
   * Turns posts into draft products.
   *
   * The draft carries what the post actually contains: the caption as a
   * description, and the pictures. It carries no price, no stock and no
   * variant, because a post does not hold those — the seller supplies them,
   * and until they do the draft stays unpublished and uncustomer-visible.
   *
   * Each new product is tagged back to the post it came from, so the content
   * becomes shoppable the moment the seller finishes the draft.
   */
  async toDrafts(storeId: string, input: ContentToDraftInput) {
    const posts = await this.prisma.storeContentPost.findMany({
      where: { id: { in: input.postIds }, storeId },
      include: { images: { orderBy: { position: "asc" } } },
    });
    if (posts.length === 0) {
      throw new NotFoundException("None of those posts are in your library.");
    }

    const createdDraftIds: string[] = [];
    const skipped: Array<{ postId: string; reason: string }> = [];

    for (const post of posts) {
      if (post.images.length === 0) {
        skipped.push({
          postId: post.id,
          reason: "That post has no pictures to put on a product.",
        });
        continue;
      }

      const caption = post.caption ?? post.sourceCaption ?? "";
      const name = draftNameFrom(post.headline, caption);
      const slug = await this.uniqueSlug(storeId, name);

      const draftId = await this.prisma.$transaction(async (transaction) => {
        const product = await transaction.product.create({
          data: {
            storeId,
            name,
            slug,
            description: caption || null,
            // Never published on creation: a draft without a price is not a
            // thing a customer should be able to reach.
            active: false,
          },
          select: { id: true },
        });

        for (const [index, image] of post.images.entries()) {
          await transaction.productImage.create({
            data: {
              productId: product.id,
              url: image.url,
              storageKey: image.storageKey,
              // Records which post this came from, so the import picker can
              // tell the seller it has already been brought in.
              instagramMediaId: post.externalId,
              position: index,
            },
          });
        }

        await transaction.storeContentProductTag.create({
          data: {
            postId: post.id,
            productId: product.id,
            position: 0,
          },
        });

        return product.id;
      });

      createdDraftIds.push(draftId);
    }

    return { createdDraftIds, skipped };
  }

  /* ---------------------------------------------------------------- */
  /* Public view                                                        */
  /* ---------------------------------------------------------------- */

  /**
   * The content a customer sees on a storefront.
   *
   * Only VISIBLE posts, and only tags for products that are actually
   * purchasable — a tile never links a customer to a draft or to something
   * out of stock.
   */
  async publicFeed(
    storeSlug: string,
    limit: number,
  ): Promise<PublicContentPost[]> {
    const store = await this.prisma.store.findFirst({
      where: { slug: storeSlug, active: true },
      select: { id: true },
    });
    if (!store) throw new NotFoundException("Store not found.");

    const posts = await this.prisma.storeContentPost.findMany({
      where: { storeId: store.id, status: StoreContentStatus.VISIBLE },
      orderBy: [{ position: "asc" }, { postedAt: "desc" }],
      take: Math.min(Math.max(limit, 1), 60),
      include: postInclude,
    });

    return posts.map((post) => toPublicView(post));
  }

  /**
   * The buyer-facing feed, across every creator.
   *
   * Posts from creators the buyer follows come first. That is the whole point
   * of following on this platform — without it, following is a number and a
   * list and nothing else.
   *
   * It is a preference, not a filter: once the followed posts run out the feed
   * continues with everyone else's, so a buyer who follows two sellers still
   * has something to scroll. The response says whether the order means
   * anything, so the UI can label it instead of silently reordering.
   */
  async discoveryFeed(
    viewerUserId: string | null,
    limit: number,
  ): Promise<ContentFeed> {
    const take = Math.min(Math.max(limit, 1), 60);

    const followedStoreIds = viewerUserId
      ? (
          await this.prisma.storeFollower.findMany({
            where: { userId: viewerUserId },
            select: { storeId: true },
          })
        ).map((row) => row.storeId)
      : [];

    const visible = {
      status: StoreContentStatus.VISIBLE,
      store: { active: true },
    };
    const include = { ...postInclude, ...feedInclude };

    // Two reads rather than one ordered by a computed column: Prisma cannot
    // order by "is this store followed", and faking it with raw SQL would put
    // the feed's rules somewhere the type checker cannot see them.
    const followed =
      followedStoreIds.length > 0
        ? await this.prisma.storeContentPost.findMany({
            where: { ...visible, storeId: { in: followedStoreIds } },
            orderBy: { postedAt: "desc" },
            take,
            include,
          })
        : [];

    const rest =
      followed.length < take
        ? await this.prisma.storeContentPost.findMany({
            where:
              followedStoreIds.length > 0
                ? { ...visible, storeId: { notIn: followedStoreIds } }
                : visible,
            orderBy: { postedAt: "desc" },
            take: take - followed.length,
            include,
          })
        : [];

    const posts = [
      ...followed.map((post) => this.toFeedView(post, true)),
      ...rest.map((post) => this.toFeedView(post, false)),
    ];

    return {
      posts,
      // Only true when following actually changed the order. A buyer who
      // follows nobody is shown the plain recent feed and told as much.
      personalised: followed.length > 0,
      fromFollowed: followed.length,
    };
  }

  /**
   * One visible post, for its own page.
   *
   * A pending or hidden post is a 404 here, not an empty page: a link to a
   * post the seller has taken down should behave like a link to something that
   * is not there, because that is what it is.
   */
  async publicPost(
    storeSlug: string,
    postId: string,
  ): Promise<PublicContentPost> {
    const post = await this.prisma.storeContentPost.findFirst({
      where: {
        id: postId,
        status: StoreContentStatus.VISIBLE,
        store: { slug: storeSlug, active: true },
      },
      include: postInclude,
    });
    if (!post) throw new NotFoundException("That post is not available.");
    return toPublicView(post);
  }

  /* ---------------------------------------------------------------- */

  private toFeedView(post: FeedRow, followed: boolean): FeedContentPost {
    return {
      ...toPublicView(post),
      creator: {
        name: post.store.name,
        username: post.store.slug,
        logoUrl: post.store.logoUrl,
      },
      followed,
    };
  }

  private async assertOwned(storeId: string, postId: string) {
    const post = await this.prisma.storeContentPost.findFirst({
      where: { id: postId, storeId },
      select: { id: true },
    });
    if (!post) throw new NotFoundException("That post is not in your library.");
  }

  /** Slug stays unique per store; two stores may both have "white-tee". */
  private async uniqueSlug(storeId: string, name: string): Promise<string> {
    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "product";
    for (let suffix = 0; suffix < 50; suffix += 1) {
      const candidate = suffix === 0 ? base : `${base}-${suffix + 1}`;
      const clash = await this.prisma.product.findFirst({
        where: { storeId, slug: candidate },
        select: { id: true },
      });
      if (!clash) return candidate;
    }
    return `${base}-${Date.now()}`;
  }
}

/**
 * The customer-facing shape.
 *
 * One function, used by both the feed and the single-post read, so a tag
 * filtered out of one can never slip through the other.
 */
function toPublicView(post: PostRow): PublicContentPost {
  const view = toSellerView(post);
  return {
    id: view.id,
    headline: view.headline,
    caption: view.caption ?? view.sourceCaption,
    permalink: view.permalink,
    postedAt: view.postedAt,
    images: view.images,
    productTags: view.productTags.filter((tag) => tag.purchasable),
  };
}

function toSellerView(post: PostRow): StoreContentPost {
  return {
    id: post.id,
    source: post.source,
    kind: post.kind,
    status: post.status,
    sourceCaption: post.sourceCaption,
    caption: post.caption,
    headline: post.headline,
    permalink: post.permalink,
    postedAt: post.postedAt.toISOString(),
    position: post.position,
    images: post.images.map((image) => ({
      id: image.id,
      url: image.url,
      width: image.width,
      height: image.height,
      position: image.position,
    })),
    productTags: post.productTags.map((tag) => toTagView(tag)),
    updatedAt: post.updatedAt.toISOString(),
  };
}

function toTagView(
  tag: PostRow["productTags"][number],
): StoreContentProductTag {
  const prices = tag.product.variants.map((variant) => variant.price);
  const inStock = tag.product.variants.some(
    (variant) =>
      (variant.inventory?.quantity ?? 0) - (variant.inventory?.reserved ?? 0) >
      0,
  );

  return {
    productId: tag.product.id,
    name: tag.product.name,
    slug: tag.product.slug,
    imageUrl: tag.product.images[0]?.url ?? null,
    price: lowestPrice(prices),
    // A draft or sold-out product is not something to send a customer to.
    purchasable: tag.product.active && prices.length > 0 && inStock,
  };
}

/** The "from" price, which is what a tile with several options should show. */
function lowestPrice(prices: Prisma.Decimal[]): Money | null {
  if (prices.length === 0) return null;
  const lowest = prices.reduce((min, price) => (price.lt(min) ? price : min));
  return { amount: lowest.toFixed(2), currency: "PKR" };
}

/**
 * A name for the draft a post becomes.
 *
 * Taken from the seller's headline, or the first line of the caption — and
 * never invented. Captions regularly open with emoji or a greeting, so this is
 * a starting point the seller is expected to correct, which is exactly why the
 * draft cannot be published without passing through the product form.
 */
function draftNameFrom(headline: string | null, caption: string): string {
  const candidate = (headline ?? caption.split("\n")[0] ?? "")
    .replace(/[#@]\S+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
  return candidate.length >= 2 ? candidate : "Untitled post";
}
