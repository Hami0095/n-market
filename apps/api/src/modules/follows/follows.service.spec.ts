import { NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { FollowsService } from "./follows.service";

/**
 * Following a seller.
 *
 * Two of these were built in parallel and this is the one that was kept, so
 * these cover the behaviour the surface depends on rather than the shape of the
 * code: that following twice is harmless, that the count is counted rather than
 * cached, and that a shop nobody can open is not followable.
 */

type Mocks = {
  storeActive?: boolean;
  storeMissing?: boolean;
  existingFollow?: boolean;
  followerCount?: number;
};

function prismaMock({
  storeActive = true,
  storeMissing = false,
  existingFollow = false,
  followerCount = 3,
}: Mocks = {}) {
  const upsert = jest.fn().mockResolvedValue({ id: "follow-1" });
  const deleteMany = jest.fn().mockResolvedValue({ count: 1 });
  const count = jest.fn().mockResolvedValue(followerCount);
  const findUnique = jest
    .fn()
    .mockResolvedValue(existingFollow ? { id: "follow-1" } : null);
  const findMany = jest.fn().mockResolvedValue([]);

  const prisma = {
    store: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          storeMissing ? null : { id: "store-1", active: storeActive },
        ),
    },
    storeFollow: { upsert, deleteMany, count, findUnique, findMany },
  } as unknown as PrismaService;

  return { prisma, upsert, deleteMany, count, findUnique, findMany };
}

describe("FollowsService", () => {
  it("following twice is a no-op, not a second row", async () => {
    const { prisma, upsert } = prismaMock();

    const result = await new FollowsService(prisma).follow(
      "user-1",
      "sana-threadworks",
    );

    // An upsert with an empty update is what makes a double tap harmless: the
    // second press neither fails nor changes when the follow began.
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { userId: "user-1", storeId: "store-1" },
        update: {},
      }),
    );
    expect(result).toEqual({ following: true, followerCount: 3 });
  });

  it("reads the follower count rather than trusting a stored total", async () => {
    const { prisma, count } = prismaMock({ followerCount: 12 });

    const result = await new FollowsService(prisma).getPublicCount(
      "sana-threadworks",
    );

    expect(count).toHaveBeenCalledWith({ where: { storeId: "store-1" } });
    expect(result).toEqual({ followerCount: 12 });
  });

  it("lower-cases the handle, so @Sana and @sana are one shop", async () => {
    const { prisma } = prismaMock();

    await new FollowsService(prisma).getPublicCount("Sana-Threadworks");

    expect(prisma.store.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "sana-threadworks" } }),
    );
  });

  it("refuses to follow a deactivated store", async () => {
    const { prisma, upsert } = prismaMock({ storeActive: false });

    await expect(
      new FollowsService(prisma).follow("user-1", "closed-shop"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("refuses to follow a store that does not exist", async () => {
    const { prisma } = prismaMock({ storeMissing: true });

    await expect(
      new FollowsService(prisma).follow("user-1", "no-such-shop"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("reports the viewer's own state alongside the public count", async () => {
    const { prisma } = prismaMock({ existingFollow: true, followerCount: 7 });

    const result = await new FollowsService(prisma).getStatus(
      "user-1",
      "sana-threadworks",
    );

    expect(result).toEqual({ following: true, followerCount: 7 });
  });

  it("leaves deactivated stores out of the customer's own list", async () => {
    const { prisma, findMany } = prismaMock();

    await new FollowsService(prisma).listFollowing("user-1");

    // A customer's list should not hold a shop they can no longer open.
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", store: { active: true } },
        orderBy: { createdAt: "desc" },
      }),
    );
  });

  it("gives the seller a count and nothing else", async () => {
    const { prisma, count } = prismaMock({ followerCount: 4 });

    const result = await new FollowsService(prisma).getAudience("store-1");

    expect(count).toHaveBeenCalledWith({ where: { storeId: "store-1" } });
    expect(result).toEqual({ followerCount: 4 });
    expect(Object.keys(result)).toEqual(["followerCount"]);
  });
});
