import { Injectable, NotFoundException } from "@nestjs/common";
import { StoreContentStatus } from "@prisma/client";
import type {
  FollowedStore,
  StoreAudience,
  StoreFollowState,
} from "@marketplace/types";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

/**
 * Following a store.
 *
 * A real relationship, kept as one row per customer per store. The follower
 * count is `count(*)` over those rows on every read: there is no cached total
 * to drift, and no code path that can report a number nobody produced.
 *
 * This is not the wishlist's "saved stores", which lives in the browser and is
 * private to one device. Following is account-level, counts toward what the
 * seller sees, and survives a new phone.
 */
@Injectable()
export class FollowsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Follows a store.
   *
   * Idempotent: the unique pair means a double tap cannot produce two rows, so
   * following twice is a success that changes nothing rather than an error the
   * button has to explain.
   */
  async follow(username: string, userId: string): Promise<StoreFollowState> {
    const store = await this.requireStore(username);
    await this.prisma.storeFollower.upsert({
      where: { storeId_userId: { storeId: store.id, userId } },
      create: { storeId: store.id, userId },
      update: {},
    });
    return this.state(store.id, userId);
  }

  /** Unfollows. Also idempotent — not following is already the end state. */
  async unfollow(username: string, userId: string): Promise<StoreFollowState> {
    const store = await this.requireStore(username);
    await this.prisma.storeFollower.deleteMany({
      where: { storeId: store.id, userId },
    });
    return this.state(store.id, userId);
  }

  /** The signed-in customer's relationship with this store. */
  async getState(username: string, userId: string): Promise<StoreFollowState> {
    const store = await this.requireStore(username);
    return this.state(store.id, userId);
  }

  /**
   * The public follower count.
   *
   * Separate from `getState` because a storefront is rendered for signed-out
   * visitors too, and asking them to authenticate to see a public number would
   * be absurd.
   */
  async getPublicCount(username: string): Promise<{ followerCount: number }> {
    const store = await this.requireStore(username);
    return {
      followerCount: await this.prisma.storeFollower.count({
        where: { storeId: store.id },
      }),
    };
  }

  /** Stores this customer follows, most recently followed first. */
  async listFollowing(userId: string): Promise<FollowedStore[]> {
    const rows = await this.prisma.storeFollower.findMany({
      where: { userId, store: { active: true } },
      orderBy: { createdAt: "desc" },
      select: {
        createdAt: true,
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            bio: true,
            _count: {
              select: {
                contentPosts: { where: { status: StoreContentStatus.VISIBLE } },
              },
            },
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.store.id,
      name: row.store.name,
      username: row.store.slug,
      logoUrl: row.store.logoUrl,
      bio: row.store.bio,
      followedAt: row.createdAt.toISOString(),
      visibleContentCount: row.store._count.contentPosts,
    }));
  }

  /** What the seller sees about their own store: a count, and nothing else. */
  async getAudience(storeId: string): Promise<StoreAudience> {
    return {
      followerCount: await this.prisma.storeFollower.count({
        where: { storeId },
      }),
    };
  }

  /* ---------------------------------------------------------------- */

  private async state(
    storeId: string,
    userId: string,
  ): Promise<StoreFollowState> {
    const [followerCount, own] = await Promise.all([
      this.prisma.storeFollower.count({ where: { storeId } }),
      this.prisma.storeFollower.findUnique({
        where: { storeId_userId: { storeId, userId } },
        select: { id: true },
      }),
    ]);
    return { following: own !== null, followerCount };
  }

  /**
   * An inactive store cannot be followed.
   *
   * A seller who has taken their shop down should not keep gathering an
   * audience behind a page nobody can reach.
   */
  private async requireStore(username: string) {
    const store = await this.prisma.store.findFirst({
      where: { slug: username, active: true },
      select: { id: true },
    });
    if (!store) throw new NotFoundException("Store not found.");
    return store;
  }
}
