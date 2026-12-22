import { NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { CreatorsService } from "./creators.service";

/**
 * The public creator profile.
 *
 * The behaviour worth protecting: every number is counted from rows that
 * exist, "posts" means what is on the profile now rather than everything ever
 * imported, an inactive store has no public profile, and the row of other
 * creators is not pretending to be a recommendation.
 */

function storeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "store-1",
    name: "Sana Threadworks",
    slug: "sanathreadworks",
    bio: "Hand-block printed lawn, cut in Lahore.",
    logoUrl: null,
    instagramUsername: "sanathreadworks",
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    seller: { verified: false },
    _count: { followers: 4, contentPosts: 9, products: 12 },
    ...overrides,
  };
}

describe("CreatorsService", () => {
  it("counts posts, followers and products from rows rather than a stored total", async () => {
    const findFirst = jest.fn().mockResolvedValue(storeRow());
    const prisma = { store: { findFirst } } as unknown as PrismaService;

    const profile = await new CreatorsService(prisma).getProfile(
      "sanathreadworks",
    );

    expect(profile).toMatchObject({
      followerCount: 4,
      postCount: 9,
      productCount: 12,
    });

    // "Posts" is what is on the profile now, not everything ever imported, and
    // "products" is what is published, not every draft.
    const counts = findFirst.mock.calls[0][0].select._count.select;
    expect(counts.contentPosts.where).toEqual({ status: "VISIBLE" });
    expect(counts.products.where).toEqual({ active: true });
  });

  it("reports no engagement metrics, because none are recorded", async () => {
    const prisma = {
      store: { findFirst: jest.fn().mockResolvedValue(storeRow()) },
    } as unknown as PrismaService;

    const profile = await new CreatorsService(prisma).getProfile("sana");

    for (const field of ["views", "likes", "engagementRate", "reach"]) {
      expect(profile).not.toHaveProperty(field);
    }
  });

  it("carries the platform's own seller verification, not an Instagram badge", async () => {
    const prisma = {
      store: {
        findFirst: jest
          .fn()
          .mockResolvedValue(storeRow({ seller: { verified: true } })),
      },
    } as unknown as PrismaService;

    await expect(
      new CreatorsService(prisma).getProfile("sana"),
    ).resolves.toMatchObject({ verified: true });
  });

  it("has no public profile for an inactive store", async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = { store: { findFirst } } as unknown as PrismaService;

    await expect(
      new CreatorsService(prisma).getProfile("sana"),
    ).rejects.toThrow(NotFoundException);
    expect(findFirst.mock.calls[0][0].where).toMatchObject({ active: true });
  });

  it("lists only creators who actually have something on their profile", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { store: { findMany } } as unknown as PrismaService;

    await new CreatorsService(prisma).listCreators(8, "sanathreadworks");

    const where = findMany.mock.calls[0][0].where;
    expect(where.contentPosts).toEqual({ some: { status: "VISIBLE" } });
    expect(where.slug).toEqual({ not: "sanathreadworks" });
    // Ordered by date, not by a score: nothing here claims to be ranked.
    expect(findMany.mock.calls[0][0].orderBy).toEqual({ createdAt: "desc" });
  });

  it("caps how many creators one request can ask for", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { store: { findMany } } as unknown as PrismaService;

    await new CreatorsService(prisma).listCreators(5000);

    expect(findMany.mock.calls[0][0].take).toBe(24);
  });
});
