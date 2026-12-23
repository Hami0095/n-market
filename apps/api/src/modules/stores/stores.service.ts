import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 48;

@Injectable()
export class StoresService {
  constructor(private readonly prisma: PrismaService) {}

  async listStores(params: { q?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      params.pageSize ?? DEFAULT_PAGE_SIZE,
    );
    const skip = (page - 1) * pageSize;

    const where: Prisma.StoreWhereInput = { active: true };
    if (params.q) {
      const term = params.q.trim();
      where.OR = [
        { name: { contains: term, mode: "insensitive" } },
        { slug: { contains: term, mode: "insensitive" } },
        { bio: { contains: term, mode: "insensitive" } },
      ];
    }

    const [stores, total] = await Promise.all([
      this.prisma.store.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: { products: { where: { active: true } } },
          },
        },
      }),
      this.prisma.store.count({ where }),
    ]);

    return {
      items: stores.map((s) => this.toCard(s)),
      page,
      pageSize,
      total,
      hasMore: skip + pageSize < total,
    };
  }

  async getPublicStore(slug: string) {
    const store = await this.prisma.store.findUnique({
      where: { slug: slug.toLowerCase() },
      include: {
        products: {
          where: { active: true },
          select: {
            categoryId: true,
            category: { select: { id: true, name: true, slug: true } },
          },
        },
        _count: { select: { products: { where: { active: true } } } },
        // Read separately from the store's own branding, and filtered below to
        // the fields the seller actually opted into.
        instagramProfile: {
          select: {
            username: true,
            biography: true,
            pictureUrl: true,
            useBiography: true,
            usePicture: true,
          },
        },
      },
    });

    if (!store || !store.active) return null;

    const categoryMap = new Map<
      string,
      { id: string; name: string; slug: string; count: number }
    >();
    for (const product of store.products) {
      if (!product.category) continue;
      const entry = categoryMap.get(product.category.id);
      if (entry) {
        entry.count += 1;
      } else {
        categoryMap.set(product.category.id, { ...product.category, count: 1 });
      }
    }

    return {
      id: store.id,
      name: store.name,
      username: store.slug,
      bio: store.bio,
      logoUrl: store.logoUrl,
      coverImageUrl: store.coverImageUrl,
      instagramUsername: store.instagramUsername,
      instagramProfile: publicInstagramProfile(store.instagramProfile),
      appearance: {
        theme: this.mapTheme(store.theme),
        primaryColor: store.primaryColor,
        secondaryColor: store.secondaryColor,
        font: "SANS" as const,
        layout: "STANDARD" as const,
        productGridColumns: 3 as const,
      },
      policies: { returns: null, shipping: null, exchange: null },
      delivery: {
        flatFee: null,
        freeAbove: null,
        estimatedDaysMin: null,
        estimatedDaysMax: null,
        cities: [],
      },
      // The shop's business contact, published on purpose: a buyer deciding
      // whether to order from a small seller wants a way to ask first, and the
      // storefront renders both as tel: and mailto: links. The seller types
      // these into their own store settings, so they are the shop's contact
      // rather than the person's. `sellerId` stays out — it links the shop to
      // the user account behind it and no buyer needs it.
      contactEmail: store.contactEmail,
      contactPhone: store.contactPhone,
      city: null,
      productCount: store._count.products,
      categories: Array.from(categoryMap.values()).map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        parentId: null,
        productCount: cat.count,
        imageUrl: null,
      })),
      createdAt: store.createdAt.toISOString(),
    };
  }

  async listStoreProducts(
    slug: string,
    params: { q?: string; category?: string },
  ) {
    const store = await this.prisma.store.findUnique({
      where: { slug: slug.toLowerCase() },
      select: { id: true, active: true },
    });
    if (!store || !store.active) return [];

    const categoryFilter = params.category
      ? await this.prisma.category.findFirst({
          where: { slug: params.category },
          select: { id: true },
        })
      : null;

    const where: Prisma.ProductWhereInput = {
      storeId: store.id,
      active: true,
      ...(categoryFilter ? { categoryId: categoryFilter.id } : {}),
      ...(params.q
        ? { name: { contains: params.q.trim(), mode: "insensitive" } }
        : {}),
    };

    const products = await this.prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        images: { orderBy: { position: "asc" }, take: 1 },
        variants: { include: { inventory: true } },
        category: { select: { id: true, name: true } },
        store: { select: { id: true, name: true, slug: true, logoUrl: true } },
      },
    });

    return products.map((p) => this.toProductCard(p)).filter(Boolean);
  }

  /* ------------------------------------------------------------------ */

  private toCard(store: {
    id: string;
    name: string;
    slug: string;
    bio: string | null;
    logoUrl: string | null;
    createdAt: Date;
    coverImageUrl: string | null;
    _count: { products: number };
  }) {
    const ageMs = Date.now() - store.createdAt.getTime();
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;
    return {
      id: store.id,
      name: store.name,
      username: store.slug,
      bio: store.bio,
      logoUrl: store.logoUrl,
      coverImageUrl: store.coverImageUrl,
      productCount: store._count.products,
      city: null,
      ...(ageMs < thirtyDays ? { isNew: true } : {}),
    };
  }

  private toProductCard(product: {
    id: string;
    slug: string;
    name: string;
    createdAt: Date;
    images: Array<{ url: string }>;
    variants: Array<{
      price: Prisma.Decimal;
      inventory: { quantity: number; reserved: number } | null;
    }>;
    category: { id: string; name: string } | null;
    store: { id: string; name: string; slug: string; logoUrl: string | null };
  }) {
    if (!product.variants.length) return null;
    const cheapest = product.variants.reduce(
      (min, v) => (v.price.lessThan(min.price) ? v : min),
      product.variants[0]!,
    );
    const stock = product.variants.reduce(
      (sum, v) => sum + (v.inventory?.quantity ?? 0),
      0,
    );
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: { amount: cheapest.price.toFixed(0), currency: "PKR" as const },
      compareAtPrice: null,
      imageUrl: product.images[0]?.url ?? null,
      imageAlt: product.name,
      store: {
        id: product.store.id,
        name: product.store.name,
        username: product.store.slug,
        logoUrl: product.store.logoUrl,
      },
      categoryName: product.category?.name ?? null,
      available: stock > 0,
    };
  }

  private mapTheme(theme: string): "MINIMAL" | "VIBRANT" | "ARTISAN" | "TECH" {
    if (theme === "BOLD") return "VIBRANT";
    if (theme === "CLASSIC") return "ARTISAN";
    return "MINIMAL";
  }
}

/**
 * Narrows an imported Instagram profile to what a buyer may see.
 *
 * Opt-in is checked per field, so a seller who wanted the photo but not the
 * bio gets exactly that. A field that is switched on but empty — Instagram
 * stopped returning it — comes out null rather than as an empty line on the
 * page. Follower counts, the account type and Instagram's display name are
 * never published: the seller imported them to look at, not to broadcast.
 */
function publicInstagramProfile(
  profile: {
    username: string;
    biography: string | null;
    pictureUrl: string | null;
    useBiography: boolean;
    usePicture: boolean;
  } | null,
) {
  if (!profile) return null;
  const biography = profile.useBiography ? profile.biography : null;
  const pictureUrl = profile.usePicture ? profile.pictureUrl : null;
  if (!biography && !pictureUrl) return null;
  return { username: profile.username, biography, pictureUrl };
}
