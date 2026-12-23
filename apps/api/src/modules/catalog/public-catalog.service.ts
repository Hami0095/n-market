import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

type Money = { amount: string; currency: "PKR" };
type StoreRef = {
  id: string;
  name: string;
  username: string;
  logoUrl: string | null;
};

export type PublicProductQuery = {
  q?: string;
  category?: string;
  store?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: "NEWEST" | "POPULAR" | "PRICE_ASC" | "PRICE_DESC";
  page?: number;
  pageSize?: number;
  inStock?: boolean;
};

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 48;

@Injectable()
export class PublicCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listProducts(query: PublicProductQuery) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE),
    );
    const skip = (page - 1) * pageSize;

    const where = await this.buildWhere(query);

    const orderBy = this.buildOrderBy(query.sort);

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: {
          images: { orderBy: { position: "asc" }, take: 1 },
          variants: { include: { inventory: true } },
          category: { select: { id: true, name: true } },
          store: {
            select: { id: true, name: true, slug: true, logoUrl: true },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: items.map((p) => this.toCard(p)),
      page,
      pageSize,
      total,
      hasMore: skip + pageSize < total,
    };
  }

  async getProductBySlug(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, active: true, store: { active: true } },
      include: {
        images: { orderBy: { position: "asc" } },
        variants: { include: { inventory: true } },
        category: { select: { id: true, name: true, slug: true } },
        store: { select: { id: true, name: true, slug: true, logoUrl: true } },
      },
    });
    return product ? this.toDetail(product) : null;
  }

  async listTrending(limit: number) {
    const products = await this.prisma.product.findMany({
      where: { active: true, store: { active: true } },
      orderBy: { createdAt: "desc" },
      take: Math.min(50, limit),
      include: {
        images: { orderBy: { position: "asc" }, take: 1 },
        variants: { include: { inventory: true } },
        category: { select: { id: true, name: true } },
        store: { select: { id: true, name: true, slug: true, logoUrl: true } },
      },
    });
    return products.map((p) => this.toCard(p, "TRENDING"));
  }

  async listRelated(slug: string, limit: number) {
    const source = await this.prisma.product.findFirst({
      where: { slug, active: true },
      select: { id: true, storeId: true, categoryId: true },
    });
    if (!source) return [];

    const products = await this.prisma.product.findMany({
      where: {
        active: true,
        store: { active: true },
        id: { not: source.id },
        OR: [
          { storeId: source.storeId },
          ...(source.categoryId ? [{ categoryId: source.categoryId }] : []),
        ],
      },
      take: Math.min(20, limit),
      orderBy: { createdAt: "desc" },
      include: {
        images: { orderBy: { position: "asc" }, take: 1 },
        variants: { include: { inventory: true } },
        category: { select: { id: true, name: true } },
        store: { select: { id: true, name: true, slug: true, logoUrl: true } },
      },
    });

    return products.map((p) => this.toCard(p));
  }

  /* ------------------------------------------------------------------ */

  private async buildWhere(
    query: PublicProductQuery,
  ): Promise<Prisma.ProductWhereInput> {
    const where: Prisma.ProductWhereInput = {
      active: true,
      store: { active: true },
    };

    if (query.q) {
      const term = query.q.trim();
      where.OR = [
        { name: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
      ];
    }

    if (query.category) {
      const cat = await this.prisma.category.findFirst({
        where: { slug: query.category },
        select: { id: true },
      });
      if (cat) where.categoryId = cat.id;
    }

    if (query.store) {
      const store = await this.prisma.store.findFirst({
        where: { slug: query.store },
        select: { id: true },
      });
      if (store) where.storeId = store.id;
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      const variantWhere: Prisma.ProductVariantWhereInput = {};
      if (query.minPrice !== undefined) {
        variantWhere.price = { gte: new Prisma.Decimal(query.minPrice) };
      }
      if (query.maxPrice !== undefined) {
        const existing = variantWhere.price as Prisma.DecimalFilter | undefined;
        variantWhere.price = {
          ...existing,
          lte: new Prisma.Decimal(query.maxPrice),
        };
      }
      where.variants = { some: variantWhere };
    }

    if (query.inStock) {
      where.variants = {
        ...(where.variants as object | undefined),
        some: {
          ...((where.variants as { some?: object })?.some ?? {}),
          inventory: { quantity: { gt: 0 } },
        },
      };
    }

    return where;
  }

  private buildOrderBy(
    sort?: PublicProductQuery["sort"],
  ):
    | Prisma.ProductOrderByWithRelationInput
    | Prisma.ProductOrderByWithRelationInput[] {
    switch (sort) {
      case "PRICE_ASC":
        return { variants: { _count: "asc" } };
      case "PRICE_DESC":
        return { variants: { _count: "desc" } };
      case "POPULAR":
        return { cartItems: { _count: "desc" } };
      case "NEWEST":
      default:
        return { createdAt: "desc" };
    }
  }

  /* ------------------------------------------------------------------ */

  async suggest(q: string) {
    const term = q.trim();
    if (term.length < 2) return { products: [], stores: [], categories: [] };

    const [products, stores, categories] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          active: true,
          store: { active: true },
          name: { contains: term, mode: "insensitive" },
        },
        select: {
          id: true,
          slug: true,
          name: true,
          images: { select: { url: true }, orderBy: { position: "asc" }, take: 1 },
          store: { select: { slug: true } },
        },
        take: 5,
      }),
      this.prisma.store.findMany({
        where: {
          active: true,
          OR: [
            { name: { contains: term, mode: "insensitive" } },
            { slug: { contains: term, mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true, slug: true, logoUrl: true },
        take: 3,
      }),
      this.prisma.category.findMany({
        where: { name: { contains: term, mode: "insensitive" } },
        select: { id: true, name: true, slug: true },
        take: 4,
      }),
    ]);

    return {
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        imageUrl: p.images[0]?.url ?? null,
        storeSlug: p.store.slug,
      })),
      stores: stores.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        logoUrl: s.logoUrl,
      })),
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
      })),
    };
  }

  private cheapestVariant(
    variants: Array<{
      price: Prisma.Decimal;
      inventory: { quantity: number; reserved: number } | null;
    }>,
  ) {
    return variants.reduce(
      (cheapest, v) => (v.price.lessThan(cheapest.price) ? v : cheapest),
      variants[0]!,
    );
  }

  private totalStock(
    variants: Array<{
      inventory: { quantity: number; reserved: number } | null;
    }>,
  ): number {
    return variants.reduce((sum, v) => sum + (v.inventory?.quantity ?? 0), 0);
  }

  private money(decimal: Prisma.Decimal): Money {
    return { amount: decimal.toFixed(0), currency: "PKR" };
  }

  private storeRef(store: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
  }): StoreRef {
    return {
      id: store.id,
      name: store.name,
      username: store.slug,
      logoUrl: store.logoUrl,
    };
  }

  private toCard(
    product: {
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
    },
    forceBadge?: "NEW" | "TRENDING" | "LOW_STOCK",
  ) {
    if (!product.variants.length) return null;
    const cheapest = this.cheapestVariant(product.variants);
    const stock = this.totalStock(product.variants);
    const available = stock > 0;

    let badge: "NEW" | "TRENDING" | "LOW_STOCK" | undefined = forceBadge;
    if (!badge) {
      const ageMs = Date.now() - product.createdAt.getTime();
      const sevenDays = 7 * 24 * 60 * 60 * 1000;
      if (ageMs < sevenDays) badge = "NEW";
      else if (stock > 0 && stock <= 5) badge = "LOW_STOCK";
    }

    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: this.money(cheapest.price),
      compareAtPrice: null,
      imageUrl: product.images[0]?.url ?? null,
      imageAlt: product.name,
      store: this.storeRef(product.store),
      categoryName: product.category?.name ?? null,
      available,
      ...(badge ? { badge } : {}),
    };
  }

  private toDetail(product: {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
    categoryId: string | null;
    category: { id: string; name: string; slug: string } | null;
    images: Array<{ id: string; url: string; position: number }>;
    variants: Array<{
      id: string;
      sku: string;
      attributes: Prisma.JsonValue;
      price: Prisma.Decimal;
      inventory: { quantity: number; reserved: number } | null;
    }>;
    store: { id: string; name: string; slug: string; logoUrl: string | null };
  }) {
    const stock = this.totalStock(product.variants);
    const cheapest = product.variants.length
      ? this.cheapestVariant(product.variants)
      : null;

    const variants = product.variants.map((v) => {
      const qty = v.inventory?.quantity ?? 0;
      const label =
        typeof v.attributes === "object" &&
        v.attributes !== null &&
        "label" in v.attributes
          ? String((v.attributes as { label: unknown }).label)
          : v.sku;
      return {
        id: v.id,
        name: label,
        sku: v.sku,
        price: this.money(v.price),
        stockOnHand: qty,
        available: qty > 0,
        options: { Label: label },
      };
    });

    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description ?? "",
      status: (product.active ? "PUBLISHED" : "ARCHIVED") as
        "PUBLISHED" | "ARCHIVED",
      source: "MANUAL" as const,
      price: cheapest
        ? this.money(cheapest.price)
        : { amount: "0", currency: "PKR" as const },
      compareAtPrice: null,
      categoryId: product.categoryId,
      categoryName: product.category?.name ?? null,
      images: product.images.map((img) => ({
        id: img.id,
        url: img.url,
        alt: product.name,
        position: img.position,
      })),
      variants,
      stockOnHand: stock,
      available: stock > 0,
      store: this.storeRef(product.store),
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    };
  }
}
