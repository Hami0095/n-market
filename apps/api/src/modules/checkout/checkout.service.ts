import { BadRequestException, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

const FLAT_DELIVERY_FEE = 200; // PKR

export type PricedLine = {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  sku: string;
  variantName: string | null;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  store: { id: string; name: string; slug: string; logoUrl: string | null };
};

@Injectable()
export class CheckoutService {
  constructor(private readonly prisma: PrismaService) {}

  async quote(input: {
    lines: Array<{
      productId: string;
      variantId: string | null;
      quantity: number;
    }>;
    city: string;
    paymentMethod: string;
  }) {
    if (!input.lines.length) throw new BadRequestException("Cart is empty.");
    const pricedLines = await this.priceLines(input.lines);
    return this.calcTotals(pricedLines).totals;
  }

  async priceLines(
    lines: Array<{
      productId: string;
      variantId: string | null;
      quantity: number;
    }>,
  ): Promise<PricedLine[]> {
    const explicitIds = lines
      .map((l) => l.variantId)
      .filter((id): id is string => !!id);
    const productIdsNoVariant = lines
      .filter((l) => !l.variantId)
      .map((l) => l.productId);

    const orClauses: Prisma.ProductVariantWhereInput[] = [];
    if (explicitIds.length) orClauses.push({ id: { in: explicitIds } });
    if (productIdsNoVariant.length)
      orClauses.push({ productId: { in: productIdsNoVariant } });

    const variants = await this.prisma.productVariant.findMany({
      where: { OR: orClauses },
      include: {
        inventory: { select: { quantity: true, reserved: true } },
        product: {
          select: {
            id: true,
            slug: true,
            name: true,
            active: true,
            images: {
              orderBy: { position: "asc" },
              take: 1,
              select: { url: true },
            },
            store: {
              select: {
                id: true,
                name: true,
                slug: true,
                logoUrl: true,
                active: true,
              },
            },
          },
        },
      },
    });

    return lines.map((line) => {
      let variant: (typeof variants)[0] | undefined;
      if (line.variantId) {
        variant = variants.find((v) => v.id === line.variantId);
      } else {
        const candidates = variants.filter(
          (v) => v.productId === line.productId,
        );
        variant = candidates.reduce<(typeof variants)[0] | undefined>(
          (min, v) => {
            if (!min || v.price.lessThan(min.price)) return v;
            return min;
          },
          undefined,
        );
      }

      if (!variant)
        throw new BadRequestException("One or more items are unavailable.");
      if (!variant.product.active || !variant.product.store.active) {
        throw new BadRequestException(
          `${variant.product.name} is no longer available.`,
        );
      }

      const inStock =
        (variant.inventory?.quantity ?? 0) - (variant.inventory?.reserved ?? 0);
      if (inStock < line.quantity) {
        throw new BadRequestException(
          `${variant.product.name} only has ${Math.max(0, inStock)} in stock.`,
        );
      }

      return {
        variantId: variant.id,
        productId: variant.product.id,
        productSlug: variant.product.slug,
        productName: variant.product.name,
        sku: variant.sku,
        variantName: variantNameFrom(variant.attributes),
        imageUrl: variant.product.images[0]?.url ?? null,
        unitPrice: variant.price.toNumber(),
        quantity: line.quantity,
        store: {
          id: variant.product.store.id,
          name: variant.product.store.name,
          slug: variant.product.store.slug,
          logoUrl: variant.product.store.logoUrl,
        },
      };
    });
  }

  calcTotals(pricedLines: PricedLine[]) {
    const subtotal = pricedLines.reduce(
      (sum, l) => sum + l.unitPrice * l.quantity,
      0,
    );
    const deliveryFee = FLAT_DELIVERY_FEE;
    const total = subtotal + deliveryFee;
    return {
      subtotal,
      deliveryFee,
      platformFee: 0,
      discount: 0,
      total,
      totals: {
        subtotal: money(subtotal),
        deliveryFee: money(deliveryFee),
        platformFee: money(0),
        discount: money(0),
        total: money(total),
      },
    };
  }
}

function variantNameFrom(attributes: Prisma.JsonValue): string | null {
  if (
    !attributes ||
    typeof attributes !== "object" ||
    Array.isArray(attributes)
  ) {
    return null;
  }
  const values = Object.values(attributes as Record<string, string>).filter(
    Boolean,
  );
  return values.length > 0 ? values.join(" / ") : null;
}

function money(amount: number) {
  return { amount: Math.round(amount).toString(), currency: "PKR" as const };
}
