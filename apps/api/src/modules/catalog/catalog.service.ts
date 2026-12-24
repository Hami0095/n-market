import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { CatalogueProductInput } from "@marketplace/validation/catalogue";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

/**
 * Seller catalogue.
 *
 * Price and stock live on the variant, because that is where they differ. A
 * product with one option still has one variant — there is no second code path
 * for "simple" products, so stock arithmetic is the same everywhere.
 *
 * Writes run in a transaction: a product, its variants and their inventory
 * rows are created or replaced together, never half-applied.
 */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(storeId: string) {
    const products = await this.prisma.product.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      include: {
        images: { orderBy: { position: "asc" } },
        variants: { include: { inventory: true } },
        category: { select: { id: true, name: true } },
        store: { select: { id: true, name: true, slug: true, logoUrl: true } },
      },
    });
    return products.map((product) => this.toView(product));
  }

  async get(storeId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, storeId },
      include: {
        images: { orderBy: { position: "asc" } },
        variants: { include: { inventory: true } },
        category: { select: { id: true, name: true } },
        store: { select: { id: true, name: true, slug: true, logoUrl: true } },
      },
    });
    if (!product) throw new NotFoundException("Product not found.");
    return this.toView(product);
  }

  async create(storeId: string, input: CatalogueProductInput) {
    const slug = await this.uniqueSlug(storeId, input.name);

    const product = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.product.create({
        data: {
          storeId,
          name: input.name,
          slug,
          description: input.description ?? null,
          categoryId: input.categoryId ?? null,
          active: input.published,
        },
      });

      for (const variant of input.variants) {
        const createdVariant = await transaction.productVariant.create({
          data: {
            productId: created.id,
            storeId,
            sku: variant.sku,
            attributes: { label: variant.label } as Prisma.InputJsonValue,
            price: new Prisma.Decimal(variant.price),
          },
        });
        await transaction.inventory.create({
          data: { variantId: createdVariant.id, quantity: variant.stock },
        });
      }

      for (const [index, image] of (input.images ?? []).entries()) {
        await transaction.productImage.create({
          data: {
            productId: created.id,
            url: image.url,
            position: image.position ?? index,
          },
        });
      }

      return created;
    });

    return this.get(storeId, product.id);
  }

  async update(
    storeId: string,
    productId: string,
    input: CatalogueProductInput,
  ) {
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, storeId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException("Product not found.");

    await this.prisma.$transaction(async (transaction) => {
      await transaction.product.update({
        where: { id: productId },
        data: {
          name: input.name,
          description: input.description ?? null,
          categoryId: input.categoryId ?? null,
          active: input.published,
        },
      });

      const current = await transaction.productVariant.findMany({
        where: { productId },
        select: { id: true },
      });
      const keep = new Set(
        input.variants.map((variant) => variant.id).filter(Boolean) as string[],
      );

      /**
       * A variant that has ever been ordered is referenced by an immutable
       * order-item snapshot, so it is never deleted — removing it from the
       * product list only takes it out of the live catalogue.
       */
      for (const variant of current) {
        if (keep.has(variant.id)) continue;
        const ordered = await transaction.orderItem.findFirst({
          where: { variantId: variant.id },
          select: { id: true },
        });
        if (ordered) {
          await transaction.inventory.updateMany({
            where: { variantId: variant.id },
            data: { quantity: 0 },
          });
        } else {
          await transaction.productVariant.delete({
            where: { id: variant.id },
          });
        }
      }

      for (const variant of input.variants) {
        if (variant.id && keep.has(variant.id)) {
          await transaction.productVariant.update({
            where: { id: variant.id },
            data: {
              sku: variant.sku,
              attributes: { label: variant.label } as Prisma.InputJsonValue,
              price: new Prisma.Decimal(variant.price),
            },
          });
          await transaction.inventory.upsert({
            where: { variantId: variant.id },
            create: { variantId: variant.id, quantity: variant.stock },
            update: { quantity: variant.stock },
          });
        } else {
          const created = await transaction.productVariant.create({
            data: {
              productId,
              storeId,
              sku: variant.sku,
              attributes: { label: variant.label } as Prisma.InputJsonValue,
              price: new Prisma.Decimal(variant.price),
            },
          });
          await transaction.inventory.create({
            data: { variantId: created.id, quantity: variant.stock },
          });
        }
      }

      if (input.images) {
        await transaction.productImage.deleteMany({ where: { productId } });
        for (const [index, image] of input.images.entries()) {
          await transaction.productImage.create({
            data: {
              productId,
              url: image.url,
              position: image.position ?? index,
            },
          });
        }
      }
    });

    return this.get(storeId, productId);
  }

  async setPublished(storeId: string, productId: string, published: boolean) {
    const result = await this.prisma.product.updateMany({
      where: { id: productId, storeId },
      data: { active: published },
    });
    if (result.count === 0) throw new NotFoundException("Product not found.");
    return this.get(storeId, productId);
  }

  async remove(storeId: string, productId: string): Promise<void> {
    const result = await this.prisma.product.deleteMany({
      where: { id: productId, storeId },
    });
    if (result.count === 0) throw new NotFoundException("Product not found.");
  }

  /** Slug stays unique per store; two stores may both have "white-tee". */
  private async uniqueSlug(storeId: string, name: string): Promise<string> {
    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "product";
    for (let suffix = 0; suffix < 50; suffix += 1) {
      const candidate = suffix === 0 ? base : `${base}-${suffix + 1}`;
      const clash = await this.prisma.product.findFirst({
        where: { storeId, slug: candidate },
        select: { id: true },
      });
      if (!clash) return candidate;
    }
    return `${base}-${Date.now()}`;
  }

  private toView(product: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
    categoryId: string | null;
    category: { id: string; name: string } | null;
    store: { id: string; name: string; slug: string; logoUrl: string | null };
    images: Array<{ id: string; url: string; position: number }>;
    variants: Array<{
      id: string;
      sku: string;
      attributes: Prisma.JsonValue;
      price: Prisma.Decimal;
      inventory: { quantity: number; reserved: number } | null;
    }>;
  }) {
    const stockOnHand = product.variants.reduce(
      (sum, v) => sum + (v.inventory?.quantity ?? 0),
      0,
    );
    const firstVariantPrice = product.variants[0]?.price;
    const price = firstVariantPrice
      ? { amount: firstVariantPrice.toFixed(0), currency: "PKR" as const }
      : { amount: "0", currency: "PKR" as const };

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description ?? "",
      status: product.active ? ("PUBLISHED" as const) : ("DRAFT" as const),
      source: "MANUAL" as const,
      price,
      compareAtPrice: null,
      categoryId: product.categoryId,
      categoryName: product.category?.name ?? null,
      store: {
        id: product.store.id,
        name: product.store.name,
        username: product.store.slug,
        logoUrl: product.store.logoUrl,
      },
      images: product.images.map((image) => ({
        id: image.id,
        url: image.url,
        position: image.position,
        alt: "",
      })),
      variants: product.variants.map((variant) => {
        const variantStock = variant.inventory?.quantity ?? 0;
        return {
          id: variant.id,
          sku: variant.sku,
          name:
            typeof variant.attributes === "object" &&
            variant.attributes !== null &&
            "label" in variant.attributes
              ? String((variant.attributes as { label: unknown }).label)
              : variant.sku,
          price: {
            amount: variant.price.toFixed(0),
            currency: "PKR" as const,
          },
          stockOnHand: variantStock,
          available: variantStock > 0,
          options: {},
        };
      }),
      stockOnHand,
      available: product.active && stockOnHand > 0,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    };
  }
}
