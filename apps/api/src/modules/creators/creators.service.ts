import { Injectable, NotFoundException } from "@nestjs/common";
import { StoreContentStatus } from "@prisma/client";
import type { CreatorProfile, CreatorSummary } from "@marketplace/types";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

/**
 * The public creator profile.
 *
 * The storefront answers "what can I buy here?". This answers "who is this, and
 * what have they made?" — the same seller, read identity-first instead of
 * catalogue-first, which is why it is a separate read model rather than more
 * fields on the storefront.
 *
 * Every number here is counted from rows that exist. There is no engagement
 * metric, no view count and no "suggested for you": this platform ranks
 * nothing, so nothing here claims to be ranked.
 */
@Injectable()
export class CreatorsService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(username: string): Promise<CreatorProfile> {
    const store = await this.prisma.store.findFirst({
      where: { slug: username.toLowerCase(), active: true },
      select: {
        id: true,
        name: true,
        slug: true,
        bio: true,
        logoUrl: true,
        instagramUsername: true,
        createdAt: true,
        seller: { select: { verified: true } },
        _count: {
          select: {
            followers: true,
            contentPosts: { where: { status: StoreContentStatus.VISIBLE } },
            products: { where: { active: true } },
          },
        },
      },
    });
    if (!store) throw new NotFoundException("Creator not found.");

    return {
      id: store.id,
      name: store.name,
      username: store.slug,
      bio: store.bio,
      logoUrl: store.logoUrl,
      instagramUsername: store.instagramUsername,
      // The platform's own verification of the seller, not an Instagram badge.
      verified: store.seller.verified,
      joinedAt: store.createdAt.toISOString(),
      followerCount: store._count.followers,
      postCount: store._count.contentPosts,
      productCount: store._count.products,
    };
  }

  /**
   * Other creators to look at.
   *
   * Deliberately not "suggested": nothing here is personalised or ranked, so
   * calling it a suggestion would claim an intelligence this platform does not
   * have. It is the most recently joined sellers who actually have content on
   * their profile — a creator page with nothing on it is not worth sending
   * someone to.
   */
  async listCreators(
    limit: number,
    excludeUsername?: string,
  ): Promise<CreatorSummary[]> {
    const stores = await this.prisma.store.findMany({
      where: {
        active: true,
        slug: excludeUsername
          ? { not: excludeUsername.toLowerCase() }
          : undefined,
        contentPosts: { some: { status: StoreContentStatus.VISIBLE } },
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 24),
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        _count: {
          select: {
            followers: true,
            contentPosts: { where: { status: StoreContentStatus.VISIBLE } },
          },
        },
      },
    });

    return stores.map((store) => ({
      id: store.id,
      name: store.name,
      username: store.slug,
      logoUrl: store.logoUrl,
      followerCount: store._count.followers,
      postCount: store._count.contentPosts,
    }));
  }
}
