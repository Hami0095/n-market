import { Injectable, NotFoundException } from "@nestjs/common";
import { StoreContentStatus } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

@Injectable()
export class FollowsService {
  constructor(private readonly prisma: PrismaService) {}

  async follow(
    userId: string,
    storeSlug: string,
  ): Promise<{ following: true; followerCount: number }> {
    const store = await this.requireStore(storeSlug);
    await this.prisma.storeFollow.upsert({
      where: { userId_storeId: { userId, storeId: store.id } },
      create: { userId, storeId: store.id },
      update: {},
    });
    const followerCount = await this.prisma.storeFollow.count({
      where: { storeId: store.id },
    });
    return { following: true, followerCount };
  }

  async unfollow(
    userId: string,
    storeSlug: string,
  ): Promise<{ following: false; followerCount: number }> {
    const store = await this.requireStore(storeSlug);
    await this.prisma.storeFollow.deleteMany({
      where: { userId, storeId: store.id },
    });
    const followerCount = await this.prisma.storeFollow.count({
      where: { storeId: store.id },
    });
    return { following: false, followerCount };
  }

  async getStatus(
    userId: string,
    storeSlug: string,
  ): Promise<{ following: boolean; followerCount: number }> {
    const store = await this.requireStore(storeSlug);
    const [follow, followerCount] = await Promise.all([
      this.prisma.storeFollow.findUnique({
        where: { userId_storeId: { userId, storeId: store.id } },
        select: { id: true },
      }),
      this.prisma.storeFollow.count({ where: { storeId: store.id } }),
    ]);
    return { following: !!follow, followerCount };
  }

  /**
   * Stores the user follows, most recently followed first.
   *
   * Deactivated stores are left out: a customer's own list should not hold a
   * shop they can no longer open.
   *
   * `followedAt` and `visibleContentCount` are here because the customer's
   * following page shows both — when they followed, and how many of that
   * seller's posts are on their page right now, which is the reason to come
   * back.
   */
  async listFollowing(userId: string) {
    const follows = await this.prisma.storeFollow.findMany({
      where: { userId, store: { active: true } },
      orderBy: { createdAt: "desc" },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            bio: true,
            logoUrl: true,
            coverImageUrl: true,
            createdAt: true,
            _count: {
              select: {
                products: { where: { active: true } },
                contentPosts: { where: { status: StoreContentStatus.VISIBLE } },
              },
            },
          },
        },
      },
    });
    return follows.map(({ store, createdAt }) => ({
      id: store.id,
      name: store.name,
      username: store.slug,
      bio: store.bio,
      logoUrl: store.logoUrl,
      coverImageUrl: store.coverImageUrl,
      productCount: store._count.products,
      city: null,
      followedAt: createdAt.toISOString(),
      visibleContentCount: store._count.contentPosts,
    }));
  }

  /**
   * How many people follow a store, for anyone.
   *
   * Separate from `getStatus` because the count is public and the relationship
   * is not: a creator page renders for signed-out visitors, and making someone
   * authenticate to read a public number would be absurd. Always `count(*)` —
   * there is no cached total to drift.
   */
  async getPublicCount(storeSlug: string): Promise<{ followerCount: number }> {
    const store = await this.requireStore(storeSlug);
    return {
      followerCount: await this.prisma.storeFollow.count({
        where: { storeId: store.id },
      }),
    };
  }

  /**
   * What the seller sees about their own audience.
   *
   * A count, and nothing else. There is deliberately no follower list and no
   * growth series: the portal is a working tool and a seller can act on
   * neither.
   */
  async getAudience(storeId: string): Promise<{ followerCount: number }> {
    return {
      followerCount: await this.prisma.storeFollow.count({
        where: { storeId },
      }),
    };
  }

  /** Product IDs from followed stores, newest first — used to surface them at the top of feeds. */
  async followedStoreIds(userId: string): Promise<string[]> {
    const follows = await this.prisma.storeFollow.findMany({
      where: { userId },
      select: { storeId: true },
    });
    return follows.map((f) => f.storeId);
  }

  private async requireStore(slug: string) {
    const store = await this.prisma.store.findUnique({
      where: { slug: slug.toLowerCase() },
      select: { id: true, active: true },
    });
    if (!store || !store.active)
      throw new NotFoundException("Store not found.");
    return store;
  }
}
