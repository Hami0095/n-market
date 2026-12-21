import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { ContentService } from "./content.service";

/**
 * The content library.
 *
 * The behaviour worth protecting: a post never carries its own price, a seller
 * cannot tag another seller's product, pending and hidden posts never reach a
 * customer, and a post turned into a product arrives as an unpublished draft
 * with no price or stock invented for it.
 */

function postRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "post-1",
    storeId: "store-1",
    source: "INSTAGRAM",
    kind: "IMAGE",
    status: "VISIBLE",
    sourceCaption: "Hand-blocked ajrak stoles",
    caption: null,
    headline: null,
    externalId: "media-1",
    permalink: "https://instagram.com/p/abc",
    postedAt: new Date("2026-12-17T07:30:00.000Z"),
    position: 0,
    createdAt: new Date("2026-12-17T08:00:00.000Z"),
    updatedAt: new Date("2026-12-17T08:00:00.000Z"),
    images: [
      {
        id: "image-1",
        url: "https://api.local/uploads/a.jpg",
        width: null,
        height: null,
        position: 0,
      },
    ],
    productTags: [],
    ...overrides,
  };
}

function tagRow(overrides: Record<string, unknown> = {}) {
  return {
    product: {
      id: "product-1",
      name: "Ajrak stole",
      slug: "ajrak-stole",
      active: true,
      images: [{ url: "https://api.local/uploads/p.jpg" }],
      variants: [
        {
          price: new Prisma.Decimal("4500"),
          inventory: { quantity: 4, reserved: 1 },
        },
      ],
      ...((overrides.product as Record<string, unknown>) ?? {}),
    },
  };
}

function feedRow(overrides: Record<string, unknown> = {}) {
  const { store, ...rest } = overrides as {
    store?: Record<string, unknown>;
  };
  return {
    ...postRow(rest),
    store: {
      name: "Sana Threadworks",
      slug: "sanathreadworks",
      logoUrl: null,
      ...(store ?? {}),
    },
  };
}

describe("ContentService", () => {
  it("reads a tagged product's price from the product, as a from-price", async () => {
    const prisma = {
      storeContentPost: {
        findMany: jest.fn().mockResolvedValue([
          postRow({
            productTags: [
              tagRow({
                product: {
                  variants: [
                    {
                      price: new Prisma.Decimal("6000"),
                      inventory: { quantity: 2, reserved: 0 },
                    },
                    {
                      price: new Prisma.Decimal("4500"),
                      inventory: { quantity: 1, reserved: 0 },
                    },
                  ],
                },
              }),
            ],
          }),
        ]),
      },
      instagramAccount: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const library = await new ContentService(prisma).library("store-1");

    expect(library.posts[0]?.productTags[0]?.price).toEqual({
      amount: "4500.00",
      currency: "PKR",
    });
  });

  it("counts visible posts with nothing tagged, because customers cannot shop them", async () => {
    const prisma = {
      storeContentPost: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            postRow({ id: "a", status: "VISIBLE", productTags: [] }),
            postRow({ id: "b", status: "VISIBLE", productTags: [tagRow()] }),
            postRow({ id: "c", status: "PENDING", productTags: [] }),
          ]),
      },
      instagramAccount: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const library = await new ContentService(prisma).library("store-1");

    expect(library.counts).toMatchObject({
      total: 3,
      visible: 2,
      pending: 1,
      untagged: 1,
    });
  });

  it("refuses to tag a product from another store", async () => {
    const prisma = {
      storeContentPost: {
        findFirst: jest.fn().mockResolvedValue({ id: "post-1" }),
      },
      product: { findMany: jest.fn().mockResolvedValue([{ id: "product-1" }]) },
      storeContentProductTag: { deleteMany: jest.fn(), create: jest.fn() },
      $transaction: jest.fn(),
    } as unknown as PrismaService;

    await expect(
      new ContentService(prisma).setProductTags("store-1", "post-1", {
        productIds: ["product-1", "someone-elses-product"],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("hides tags for drafts and sold-out products from the public feed", async () => {
    const prisma = {
      store: { findFirst: jest.fn().mockResolvedValue({ id: "store-1" }) },
      storeContentPost: {
        findMany: jest.fn().mockResolvedValue([
          postRow({
            productTags: [
              tagRow(),
              // A draft: present in the library, never linked publicly.
              tagRow({ product: { id: "draft", active: false } }),
              // Sold out: every variant fully reserved.
              tagRow({
                product: {
                  id: "gone",
                  variants: [
                    {
                      price: new Prisma.Decimal("4500"),
                      inventory: { quantity: 2, reserved: 2 },
                    },
                  ],
                },
              }),
            ],
          }),
        ]),
      },
    } as unknown as PrismaService;

    const feed = await new ContentService(prisma).publicFeed("sana", 24);

    expect(feed[0]?.productTags).toHaveLength(1);
    expect(feed[0]?.productTags[0]?.productId).toBe("product-1");
  });

  it("asks only for visible posts when building the public feed", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      store: { findFirst: jest.fn().mockResolvedValue({ id: "store-1" }) },
      storeContentPost: { findMany },
    } as unknown as PrismaService;

    await new ContentService(prisma).publicFeed("sana", 24);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { storeId: "store-1", status: "VISIBLE" },
      }),
    );
  });

  it("puts followed creators' posts first, and keeps the rest behind them", async () => {
    const findMany = jest
      .fn()
      // First call: the followed stores' posts.
      .mockResolvedValueOnce([
        feedRow({ id: "followed-1", store: { name: "Sana", slug: "sana" } }),
      ])
      // Second: everyone else's, filling the remainder.
      .mockResolvedValueOnce([
        feedRow({ id: "other-1", store: { name: "Meher", slug: "meher" } }),
      ]);
    const prisma = {
      storeFollower: {
        findMany: jest.fn().mockResolvedValue([{ storeId: "store-1" }]),
      },
      storeContentPost: { findMany },
    } as unknown as PrismaService;

    const feed = await new ContentService(prisma).discoveryFeed("user-1", 24);

    expect(feed.posts.map((post) => post.id)).toEqual([
      "followed-1",
      "other-1",
    ]);
    expect(feed.posts[0]?.followed).toBe(true);
    expect(feed.posts[1]?.followed).toBe(false);
    expect(feed).toMatchObject({ personalised: true, fromFollowed: 1 });

    // A preference, not a filter: the second read excludes the followed
    // stores instead of restricting the feed to them.
    expect(findMany.mock.calls[0][0].where.storeId).toEqual({
      in: ["store-1"],
    });
    expect(findMany.mock.calls[1][0].where.storeId).toEqual({
      notIn: ["store-1"],
    });
  });

  it("serves a signed-out viewer the plain recent feed, and says it is not personalised", async () => {
    const findMany = jest.fn().mockResolvedValue([feedRow()]);
    const followerFindMany = jest.fn();
    const prisma = {
      storeFollower: { findMany: followerFindMany },
      storeContentPost: { findMany },
    } as unknown as PrismaService;

    const feed = await new ContentService(prisma).discoveryFeed(null, 24);

    expect(feed.personalised).toBe(false);
    expect(feed.fromFollowed).toBe(0);
    expect(feed.posts[0]?.followed).toBe(false);
    // No viewer, so no reason to ask who they follow.
    expect(followerFindMany).not.toHaveBeenCalled();
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("tells a buyer who follows nobody that the order means nothing", async () => {
    const prisma = {
      storeFollower: { findMany: jest.fn().mockResolvedValue([]) },
      storeContentPost: { findMany: jest.fn().mockResolvedValue([feedRow()]) },
    } as unknown as PrismaService;

    const feed = await new ContentService(prisma).discoveryFeed("user-1", 24);

    expect(feed.personalised).toBe(false);
  });

  it("shows only posts from active stores in the feed", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      storeFollower: { findMany: jest.fn().mockResolvedValue([]) },
      storeContentPost: { findMany },
    } as unknown as PrismaService;

    await new ContentService(prisma).discoveryFeed(null, 24);

    expect(findMany.mock.calls[0][0].where).toMatchObject({
      status: "VISIBLE",
      store: { active: true },
    });
  });

  it("creates an unpublished draft with no price or stock invented for it", async () => {
    const createProduct = jest.fn().mockResolvedValue({ id: "product-new" });
    const transaction = {
      product: { create: createProduct },
      productImage: { create: jest.fn() },
      storeContentProductTag: { create: jest.fn() },
    };
    const prisma = {
      storeContentPost: { findMany: jest.fn().mockResolvedValue([postRow()]) },
      product: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (run: (tx: unknown) => Promise<string>) =>
        run(transaction),
      ),
    } as unknown as PrismaService;

    const result = await new ContentService(prisma).toDrafts("store-1", {
      postIds: ["post-1"],
    });

    expect(result.createdDraftIds).toEqual(["product-new"]);
    const data = createProduct.mock.calls[0][0].data;
    expect(data.active).toBe(false);
    expect(data).not.toHaveProperty("price");
    expect(transaction.storeContentProductTag.create).toHaveBeenCalled();
  });

  it("skips a post with no pictures rather than creating an empty product", async () => {
    const prisma = {
      storeContentPost: {
        findMany: jest.fn().mockResolvedValue([postRow({ images: [] })]),
      },
      product: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(),
    } as unknown as PrismaService;

    const result = await new ContentService(prisma).toDrafts("store-1", {
      postIds: ["post-1"],
    });

    expect(result.createdDraftIds).toHaveLength(0);
    expect(result.skipped[0]?.reason).toContain("no pictures");
  });
});
