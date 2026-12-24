import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { asDecimal, splitAcrossSellers } from "./seller-split";
import { configuredCommissionPerUnitMinor } from "../commissions/commission-policy";
import { SellerTradingStatusService } from "../billing/seller-trading-status.service";
import { CheckoutService } from "../checkout/checkout.service";

type StoreRef = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
};

type VariantSnapshot = {
  name: string | null;
  productId: string;
  productSlug: string;
  imageUrl: string | null;
};

const STATUS_MAP: Record<OrderStatus, FrontendStatus> = {
  PENDING: "NEW",
  CONFIRMED: "ACCEPTED",
  FULFILLED: "DELIVERED",
  CANCELLED: "CANCELLED",
  REFUNDED: "CANCELLED",
};

const PAYMENT_MAP: Record<PaymentStatus, FrontendPaymentStatus> = {
  PENDING: "PENDING",
  AUTHORIZED: "AUTHORIZED",
  PAID: "PAID",
  FAILED: "FAILED",
  REFUNDED: "REFUNDED",
};

type FrontendStatus =
  | "NEW"
  | "ACCEPTED"
  | "PROCESSING"
  | "DISPATCHED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED";

type FrontendPaymentStatus =
  | "PENDING"
  | "AUTHORIZED"
  | "PAID"
  | "FAILED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";

/**
 * The currency orders are priced in.
 *
 * Matches the `currency` default on the Order model. Kept as one constant
 * because the split arithmetic and the stored amounts have to agree on how
 * many minor units a unit of money has.
 */
const ORDER_CURRENCY = "PKR";

/**
 * One payment status for an order collected as several charges.
 *
 * An order spanning two sellers is two charges, and the buyer is owed one
 * honest answer about it. The rules, in order:
 *
 *   - any charge failed        -> FAILED, because part of the basket did not
 *                                 go through and saying PAID would be a lie
 *   - every charge paid        -> PAID
 *   - anything else            -> PENDING
 *
 * PAID requires *every* charge, never a majority: an order is not paid while
 * one seller's share is still outstanding.
 */
function rollUpPaymentStatus(
  payments: ReadonlyArray<{ status: PaymentStatus }>,
): PaymentStatus {
  if (!payments.length) return PaymentStatus.PENDING;
  if (payments.some((p) => p.status === PaymentStatus.FAILED))
    return PaymentStatus.FAILED;
  if (payments.every((p) => p.status === PaymentStatus.PAID))
    return PaymentStatus.PAID;
  if (payments.every((p) => p.status === PaymentStatus.REFUNDED))
    return PaymentStatus.REFUNDED;
  return PaymentStatus.PENDING;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checkout: CheckoutService,
    private readonly trading: SellerTradingStatusService,
  ) {}

  async placeOrder(
    userId: string,
    input: {
      lines: Array<{
        productId: string;
        variantId: string | null;
        quantity: number;
      }>;
      checkout: {
        fullName: string;
        phone: string;
        email: string | null;
        addressLine1: string;
        addressLine2: string | null;
        city: string;
        province: string;
        postalCode: string | null;
        deliveryInstructions: string | null;
        paymentMethod: string;
      };
    },
  ) {
    if (!input.lines.length) throw new BadRequestException("Cart is empty.");

    const pricedLines = await this.checkout.priceLines(input.lines);
    const { subtotal, deliveryFee, discount, total } =
      this.checkout.calcTotals(pricedLines);

    const reference = await this.generateReference();

    // One charge per seller, because a destination charge carries exactly one
    // destination. The split is computed here, from the priced lines, so the
    // figures the buyer is charged and the figures the order records come from
    // the same arithmetic rather than being derived twice.
    // Read once, here, and then snapshotted onto every item below. Reading it
    // again later would let a rate change restate an order already placed.
    const commissionPerUnitMinor = configuredCommissionPerUnitMinor();
    const shares = splitAcrossSellers({
      currency: ORDER_CURRENCY,
      lines: pricedLines.map((line) => ({
        storeId: line.store.id,
        quantity: line.quantity,
        lineTotal: (line.unitPrice * line.quantity).toFixed(2),
      })),
      deliveryFee: deliveryFee.toFixed(2),
      commissionPerUnitMinor,
    });
    const storeIds = shares.map((share) => share.storeId);

    // Refused before anything is written, and before any stock is touched.
    // Off unless BILLING_CREDIT_ENFORCEMENT is set to "block", so a platform
    // that has not made this decision keeps trading. The reason is
    // deliberately vague about money: a shopper has no business being told
    // what a shop owes.
    const blocked = await this.trading.blocked(storeIds);
    if (blocked.length)
      throw new BadRequestException(
        blocked.length === 1
          ? blocked[0].reason
          : "Some shops in your basket are not taking orders at the moment. Please remove them and try again.",
      );
    // The order's own fee figure is the sum of what each charge keeps, so the
    // order and its payments cannot disagree about what the platform earned.
    const platformFee = Number(
      asDecimal(
        shares.reduce((sum, share) => sum + share.platformFee, 0),
        ORDER_CURRENCY,
      ),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          customerId: userId,
          status: OrderStatus.PENDING,
          reference,
          paymentMethod: input.checkout.paymentMethod,
          total,
          subtotal,
          deliveryFee,
          platformFee,
          discount,
          fullName: input.checkout.fullName,
          phone: input.checkout.phone,
          email: input.checkout.email,
          addressLine1: input.checkout.addressLine1,
          addressLine2: input.checkout.addressLine2,
          city: input.checkout.city,
          province: input.checkout.province,
          postalCode: input.checkout.postalCode,
          deliveryInstructions: input.checkout.deliveryInstructions,
          sellerOrders: {
            create: storeIds.map((storeId) => ({
              storeId,
              status: OrderStatus.PENDING,
            })),
          },
        },
        include: {
          sellerOrders: { select: { id: true, storeId: true } },
        },
      });

      const sellerOrderByStore = new Map(
        order.sellerOrders.map((sellerOrder) => [
          sellerOrder.storeId,
          sellerOrder.id,
        ]),
      );

      // Items are created after the seller orders, because each one records
      // which seller is fulfilling it. Commission is charged per item and
      // earned per seller order, so that link is what makes a seller's bill
      // answerable from the order itself.
      await tx.orderItem.createMany({
        data: pricedLines.map((l) => ({
          orderId: order.id,
          sellerOrderId: sellerOrderByStore.get(l.store.id)!,
          variantId: l.variantId,
          productNameSnapshot: l.productName,
          skuSnapshot: l.sku,
          variantSnapshot: {
            name: l.variantName,
            productId: l.productId,
            productSlug: l.productSlug,
            imageUrl: l.imageUrl,
          },
          purchasePriceSnapshot: l.unitPrice,
          quantity: l.quantity,
          commissionPerUnitMinor,
        })),
      });

      // Payments are attached to the seller order they collect for. A basket
      // spanning two sellers is two charges, and one row per charge is what
      // lets each be confirmed, refunded and reconciled on its own.
      const provider =
        input.checkout.paymentMethod === "COD" ? "COD" : "ONLINE";
      await tx.payment.createMany({
        data: shares.map((share) => ({
          orderId: order.id,
          sellerOrderId: sellerOrderByStore.get(share.storeId)!,
          amount: asDecimal(share.amount, ORDER_CURRENCY),
          platformFee: asDecimal(share.platformFee, ORDER_CURRENCY),
          provider,
          status: PaymentStatus.PENDING,
        })),
      });

      // Decrement inventory atomically — rolls back if any item goes negative
      for (const line of pricedLines) {
        const updated = await tx.inventory.updateMany({
          where: {
            variantId: line.variantId,
            quantity: { gte: line.quantity },
          },
          data: { quantity: { decrement: line.quantity } },
        });
        if (updated.count === 0) {
          throw new BadRequestException(
            `${line.productName} ran out of stock while placing your order.`,
          );
        }
      }

      // Re-read with the payments attached, so the caller sees the order as
      // it now stands rather than as it was a statement ago.
      return tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          items: true,
          payments: true,
          sellerOrders: { select: { id: true, storeId: true } },
        },
      });
    });

    const store = await this.fetchStore(created.sellerOrders[0]?.storeId);
    return this.toOrderDetail(created, store);
  }

  async listOrders(
    userId: string,
    params: { page?: number; pageSize?: number } = {},
  ) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(48, params.pageSize ?? 20);
    const skip = (page - 1) * pageSize;

    const where = { customerId: userId, reference: { not: null } };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        include: {
          items: { take: 1 },
          payments: true,
          sellerOrders: { select: { storeId: true }, take: 1 },
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    const storeIds = [
      ...new Set(
        orders
          .map((o) => o.sellerOrders[0]?.storeId)
          .filter((id): id is string => !!id),
      ),
    ];
    const stores =
      storeIds.length > 0
        ? await this.prisma.store.findMany({
            where: { id: { in: storeIds } },
            select: { id: true, name: true, slug: true, logoUrl: true },
          })
        : [];
    const storeMap = new Map(stores.map((s) => [s.id, s]));

    return {
      items: orders.map((o) => {
        const store = storeMap.get(o.sellerOrders[0]?.storeId ?? "") ?? null;
        return this.toOrderSummary(o, store);
      }),
      page,
      pageSize,
      total,
      hasMore: skip + pageSize < total,
    };
  }

  async getOrder(userId: string, reference: string) {
    const order = await this.prisma.order.findFirst({
      where: { customerId: userId, reference },
      include: {
        items: true,
        payments: true,
        sellerOrders: { select: { storeId: true }, take: 1 },
      },
    });
    if (!order) throw new NotFoundException("Order not found.");
    const store = await this.fetchStore(order.sellerOrders[0]?.storeId);
    return this.toOrderDetail(order, store);
  }

  async cancelOrder(userId: string, reference: string, reason: string) {
    const order = await this.prisma.order.findFirst({
      where: { customerId: userId, reference },
      include: { items: true },
    });
    if (!order) throw new NotFoundException("Order not found.");
    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException("This order is already cancelled.");
    }
    if (order.status === OrderStatus.FULFILLED) {
      throw new BadRequestException("Delivered orders cannot be cancelled.");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const o = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledReason: reason,
          cancelledAt: new Date(),
        },
        include: {
          items: true,
          payments: true,
          sellerOrders: { select: { storeId: true }, take: 1 },
        },
      });
      await tx.sellerOrder.updateMany({
        where: { orderId: order.id },
        data: { status: OrderStatus.CANCELLED },
      });
      for (const item of order.items) {
        await tx.inventory.updateMany({
          where: { variantId: item.variantId },
          data: { quantity: { increment: item.quantity } },
        });
      }
      return o;
    });

    const store = await this.fetchStore(updated.sellerOrders[0]?.storeId);
    return this.toOrderDetail(updated, store);
  }

  /* ------------------------------------------------------------------ */

  private async generateReference(): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const ref = `MK-${10000 + Math.floor(Math.random() * 90000)}`;
      const exists = await this.prisma.order.findFirst({
        where: { reference: ref },
        select: { id: true },
      });
      if (!exists) return ref;
    }
    return `MK-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  }

  private async fetchStore(
    storeId: string | undefined,
  ): Promise<StoreRef | null> {
    if (!storeId) return null;
    return this.prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, name: true, slug: true, logoUrl: true },
    });
  }

  private toOrderSummary(
    order: {
      id: string;
      reference: string | null;
      status: OrderStatus;
      paymentMethod: string;
      createdAt: Date;
      total: { toNumber(): number };
      subtotal: { toNumber(): number };
      deliveryFee: { toNumber(): number };
      platformFee: { toNumber(): number };
      discount: { toNumber(): number };
      payments: Array<{ status: PaymentStatus }>;
      items: Array<{ variantSnapshot: unknown; quantity: number }>;
    },
    store: StoreRef | null,
  ) {
    const snapshot = order.items[0]?.variantSnapshot as VariantSnapshot | null;
    const paymentStatus = rollUpPaymentStatus(order.payments);

    return {
      id: order.id,
      reference: order.reference ?? "",
      status: STATUS_MAP[order.status] ?? ("NEW" as FrontendStatus),
      paymentStatus:
        PAYMENT_MAP[paymentStatus] ?? ("PENDING" as FrontendPaymentStatus),
      paymentMethod: order.paymentMethod as "COD" | "ONLINE",
      placedAt: order.createdAt.toISOString(),
      totals: {
        subtotal: money(order.subtotal.toNumber()),
        deliveryFee: money(order.deliveryFee.toNumber()),
        platformFee: money(order.platformFee.toNumber()),
        discount: money(order.discount.toNumber()),
        total: money(order.total.toNumber()),
      },
      itemCount: order.items.length,
      store: storeToRef(store),
      thumbnailUrl: snapshot?.imageUrl ?? null,
    };
  }

  private toOrderDetail(
    order: {
      id: string;
      reference: string | null;
      status: OrderStatus;
      paymentMethod: string;
      createdAt: Date;
      total: { toNumber(): number };
      subtotal: { toNumber(): number };
      deliveryFee: { toNumber(): number };
      platformFee: { toNumber(): number };
      discount: { toNumber(): number };
      fullName: string | null;
      phone: string | null;
      email: string | null;
      addressLine1: string | null;
      addressLine2: string | null;
      city: string | null;
      province: string | null;
      postalCode: string | null;
      deliveryInstructions: string | null;
      cancelledReason: string | null;
      cancelledAt: Date | null;
      payments: Array<{ status: PaymentStatus }>;
      items: Array<{
        id: string;
        variantId: string;
        productNameSnapshot: string;
        skuSnapshot: string;
        variantSnapshot: unknown;
        purchasePriceSnapshot: { toNumber(): number };
        quantity: number;
      }>;
    },
    store: StoreRef | null,
  ) {
    const summary = this.toOrderSummary(order, store);

    return {
      ...summary,
      items: order.items.map((item) => {
        const snap = item.variantSnapshot as VariantSnapshot;
        const unitPrice = item.purchasePriceSnapshot.toNumber();
        return {
          id: item.id,
          productId: snap?.productId ?? "",
          productSlug: snap?.productSlug ?? null,
          name: item.productNameSnapshot,
          variantName: snap?.name ?? null,
          sku: item.skuSnapshot || null,
          unitPrice: money(unitPrice),
          quantity: item.quantity,
          lineTotal: money(unitPrice * item.quantity),
          imageUrl: snap?.imageUrl ?? null,
        };
      }),
      timeline: buildTimeline(order.status, order.createdAt),
      customer: {
        name: order.fullName ?? "",
        phone: order.phone ?? "",
        email: order.email ?? null,
      },
      delivery: {
        addressLine1: order.addressLine1 ?? "",
        addressLine2: order.addressLine2 ?? null,
        city: order.city ?? "",
        province: order.province ?? "",
        postalCode: order.postalCode ?? null,
        instructions: order.deliveryInstructions ?? null,
        trackingNumber: null,
        courier: null,
      },
      cancellation:
        order.status === OrderStatus.CANCELLED && order.cancelledAt
          ? {
              reason: order.cancelledReason ?? "",
              cancelledAt: order.cancelledAt.toISOString(),
              refundStatus: "NONE" as const,
            }
          : null,
    };
  }
}

function storeToRef(store: StoreRef | null) {
  if (!store) return { id: "", name: "Unknown", username: "", logoUrl: null };
  return {
    id: store.id,
    name: store.name,
    username: store.slug,
    logoUrl: store.logoUrl,
  };
}

function money(amount: number) {
  return { amount: Math.round(amount).toString(), currency: "PKR" as const };
}

function buildTimeline(
  status: OrderStatus,
  createdAt: Date,
): Array<{ status: FrontendStatus; occurredAt: string | null; note: null }> {
  const steps: FrontendStatus[] = [
    "NEW",
    "ACCEPTED",
    "PROCESSING",
    "DISPATCHED",
    "DELIVERED",
  ];
  const frontendStatus = STATUS_MAP[status] ?? "NEW";
  const currentIndex = steps.indexOf(frontendStatus);

  return steps.map((s, i) => ({
    status: s,
    occurredAt:
      i === 0
        ? createdAt.toISOString()
        : i <= currentIndex
          ? createdAt.toISOString()
          : null,
    note: null,
  }));
}
