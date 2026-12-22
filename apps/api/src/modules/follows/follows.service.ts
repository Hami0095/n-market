import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

@Injectable()
export class FollowsService {
  constructor(private readonly prisma: PrismaService) {}

  async follow(userId: string, storeSlug: string): Promise<{ following: true; followerCount: number }> {
    const store = await this.requireStore(storeSlug);
    await this.prisma.storeFollow.upsert({
      where: { userId_storeId: { userId, storeId: store.id } },
      create: { userId, storeId: store.id },
      update: {},
    });
    const followerCount = await this.prisma.storeFollow.count({ where: { storeId: store.id } });
    return { following: true, followerCount };
  }

  async unfollow(userId: string, storeSlug: string): Promise<{ following: false; followerCount: number }> {
    const store = await this.requireStore(storeSlug);
    await this.prisma.storeFollow.deleteMany({
      where: { userId, storeId: store.id },
    });
    const followerCount = await this.prisma.storeFollow.count({ where: { storeId: store.id } });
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

  /** Stores the user follows, most recently followed first. */
  async listFollowing(userId: string) {
    const follows = await this.prisma.storeFollow.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            bio: true,
            logoUrl: true,
            createdAt: true,
            _count: { select: { products: { where: { active: true } } } },
          },
        },
      },
    });
    return follows.map(({ store }) => ({
      id: store.id,
      name: store.name,
      username: store.slug,
      bio: store.bio,
      logoUrl: store.logoUrl,
      coverImageUrl: null,
      productCount: store._count.products,
      city: null,
    }));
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
    if (!store || !store.active) throw new NotFoundException("Store not found.");
    return store;
  }
}
