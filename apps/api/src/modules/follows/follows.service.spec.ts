import { NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { FollowsService } from "./follows.service";

/**
 * Following a store.
 *
 * The behaviour worth protecting: the count is always counted rather than
 * cached, following twice is not an error, an inactive store cannot gather an
 * audience, and a seller sees a number and nothing else about who follows them.
 */

describe("FollowsService", () => {
  it("counts followers rather than reading a stored total", async () => {
    const count = jest.fn().mockResolvedValue(42);
    const prisma = {
      store: { findFirst: jest.fn().mockResolvedValue({ id: "store-1" }) },
      storeFollower: {
        count,
        findUnique: jest.fn().mockResolvedValue({ id: "follow-1" }),
      },
    } as unknown as PrismaService;

    const state = await new FollowsService(prisma).getState("sana", "user-1");

    expect(state).toEqual({ following: true, followerCount: 42 });
    expect(count).toHaveBeenCalledWith({ where: { storeId: "store-1" } });
  });

  it("treats following twice as a success that changes nothing", async () => {
    const upsert = jest.fn().mockResolvedValue({ id: "follow-1" });
    const prisma = {
      store: { findFirst: jest.fn().mockResolvedValue({ id: "store-1" }) },
      storeFollower: {
        upsert,
        count: jest.fn().mockResolvedValue(1),
        findUnique: jest.fn().mockResolvedValue({ id: "follow-1" }),
      },
    } as unknown as PrismaService;

    const state = await new FollowsService(prisma).follow("sana", "user-1");

    expect(state.following).toBe(true);
    // An upsert with an empty update: the unique pair makes a second tap a
    // no-op rather than a duplicate row or a 409 the button has to explain.
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: {} }),
    );
  });

  it("reports not-following after an unfollow, without failing if there was none", async () => {
    const prisma = {
      store: { findFirst: jest.fn().mockResolvedValue({ id: "store-1" }) },
      storeFollower: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const state = await new FollowsService(prisma).unfollow("sana", "user-1");

    expect(state).toEqual({ following: false, followerCount: 0 });
  });

  it("will not let an inactive store gather an audience", async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      store: { findFirst },
      storeFollower: { upsert: jest.fn() },
    } as unknown as PrismaService;

    await expect(
      new FollowsService(prisma).follow("sana", "user-1"),
    ).rejects.toThrow(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: "sana", active: true },
      }),
    );
  });

  it("serves the public count without needing a signed-in customer", async () => {
    const prisma = {
      store: { findFirst: jest.fn().mockResolvedValue({ id: "store-1" }) },
      storeFollower: { count: jest.fn().mockResolvedValue(7) },
    } as unknown as PrismaService;

    await expect(
      new FollowsService(prisma).getPublicCount("sana"),
    ).resolves.toEqual({ followerCount: 7 });
  });

  it("tells a seller the size of their audience and nothing else about it", async () => {
    const prisma = {
      storeFollower: { count: jest.fn().mockResolvedValue(12) },
    } as unknown as PrismaService;

    const audience = await new FollowsService(prisma).getAudience("store-1");

    expect(audience).toEqual({ followerCount: 12 });
    expect(Object.keys(audience)).toEqual(["followerCount"]);
  });

  it("counts only visible posts when listing the stores a customer follows", async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        createdAt: new Date("2026-12-20T00:00:00.000Z"),
        store: {
          id: "store-1",
          name: "Sana Threadworks",
          slug: "sanathreadworks",
          logoUrl: null,
          bio: null,
          _count: { contentPosts: 3 },
        },
      },
    ]);
    const prisma = { storeFollower: { findMany } } as unknown as PrismaService;

    const following = await new FollowsService(prisma).listFollowing("user-1");

    expect(following[0]?.visibleContentCount).toBe(3);
    const select = findMany.mock.calls[0][0].select.store.select;
    expect(select._count.select.contentPosts.where).toEqual({
      status: "VISIBLE",
    });
  });
});
