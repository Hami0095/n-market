import { Injectable, NotFoundException } from "@nestjs/common";
import { PaymentStatus, type Prisma } from "@prisma/client";
import type {
  Money,
  OrderDetail,
  OrderItem,
  OrderPaymentStatus,
  OrderStatus as PortalStage,
  OrderSummary,
  OrderTimelineEntry,
  StoreRef,
} from "@marketplace/types";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { commissionForLines } from "../commissions/commission-policy";
import { FulfilmentService, type StageChange } from "./fulfilment.service";
import {
  STAGE_ORDER,
  stageOf,
  type SellerOrderStage,
} from "./seller-order-stage";

const PAYMENT_STAGE: Record<PaymentStatus, OrderPaymentStatus> = {
  PENDING: "PENDING",
  AUTHORIZED: "AUTHORIZED",
  PAID: "PAID",
  FAILED: "FAILED",
  REFUNDED: "REFUNDED",
};

/** Everything a seller order view needs, read in one query. */
const DETAIL_SELECT = {
  id: true,
  storeId: true,
  status: true,
  completedAt: true,
  shipment: {
    select: {
      status: true,
      carrier: true,
      trackingNumber: true,
      events: {
        select: { status: true, occurredAt: true, details: true },
        orderBy: { occurredAt: "asc" },
      },
    },
  },
  payment: { select: { status: true, amount: true, platformFee: true } },
  items: {
    select: {
      id: true,
      quantity: true,
      purchasePriceSnapshot: true,
      commissionPerUnitMinor: true,
      productNameSnapshot: true,
      skuSnapshot: true,
      variantSnapshot: true,
    },
  },
  order: {
    select: {
      reference: true,
      currency: true,
      paymentMethod: true,
      createdAt: true,
      fullName: true,
      phone: true,
      email: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      province: true,
      postalCode: true,
      deliveryInstructions: true,
      cancelledReason: true,
      cancelledAt: true,
    },
  },
} satisfies Prisma.SellerOrderSelect;

type SellerOrderRow = Prisma.SellerOrderGetPayload<{
  select: typeof DETAIL_SELECT;
}>;

type VariantSnapshot = {
  name: string | null;
  productId: string;
  productSlug: string | null;
  imageUrl: string | null;
};

/**
 * A seller's own orders.
 *
 * Every figure here is **this seller's share**, not the order's. A basket
 * spanning two sellers is two seller orders, two payments and two sets of
 * items; showing one seller the order's totals would show them another
 * seller's revenue. The seller's share is read from the payment attached to
 * their seller order, which is the amount the buyer was actually charged for
 * their part.
 *
 * Scoping is by `storeId` in the query, not by filtering afterwards: a
 * reference belonging to another store is a 404, not a redacted view.
 */
@Injectable()
export class SellerOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fulfilment: FulfilmentService,
  ) {}

  async list(
    storeId: string,
    filter: { stage?: PortalStage; query?: string } = {},
  ): Promise<OrderSummary[]> {
    const needle = filter.query?.trim();

    const rows = await this.prisma.sellerOrder.findMany({
      where: {
        storeId,
        ...(needle
          ? { order: { reference: { contains: needle, mode: "insensitive" } } }
          : {}),
      },
      select: DETAIL_SELECT,
      orderBy: { order: { createdAt: "desc" } },
      take: 200,
    });

    const store = await this.storeRef(storeId);
    const summaries = rows.map((row) => this.toSummary(row, store));

    // Filtered after mapping because a stage is derived from three columns and
    // a shipment, so it cannot be expressed as a `where` on one of them.
    return filter.stage
      ? summaries.filter((summary) => summary.status === filter.stage)
      : summaries;
  }

  async get(storeId: string, reference: string): Promise<OrderDetail> {
    const row = await this.findOne(storeId, reference);
    const summary = this.toSummary(row, await this.storeRef(storeId));
    const stage = stageOf(row);

    return {
      ...summary,
      items: row.items.map((item) => this.toItem(item, row.order.currency)),
      timeline: this.toTimeline(row, stage),
      customer: {
        name: row.order.fullName ?? "",
        phone: row.order.phone ?? "",
        email: row.order.email,
      },
      delivery: {
        addressLine1: row.order.addressLine1 ?? "",
        addressLine2: row.order.addressLine2,
        city: row.order.city ?? "",
        province: row.order.province ?? "",
        postalCode: row.order.postalCode,
        instructions: row.order.deliveryInstructions,
        trackingNumber: row.shipment?.trackingNumber ?? null,
        courier: row.shipment?.carrier ?? null,
      },
      cancellation:
        stage === "CANCELLED"
          ? {
              reason: cancellationReason(row),
              // The event that recorded the cancellation, preferred over the
              // order's own column: a seller cancelling their part of a basket
              // does not cancel the order, so that column is often empty.
              cancelledAt: (
                cancellationEvent(row)?.occurredAt ??
                row.order.cancelledAt ??
                row.order.createdAt
              ).toISOString(),
              refundStatus:
                row.payment?.status === PaymentStatus.REFUNDED
                  ? "REFUNDED"
                  : row.payment?.status === PaymentStatus.PAID
                    ? "PENDING"
                    : "NONE",
            }
          : null,
    };
  }

  /**
   * Moves the order on, and returns it as it now stands.
   *
   * The caller asks for a stage and renders what comes back, so the order's
   * real state is never inferred from a request having succeeded.
   */
  async changeStage(
    storeId: string,
    reference: string,
    to: PortalStage,
    options: {
      courier?: string | null;
      trackingNumber?: string | null;
      reason?: string | null;
    } = {},
  ): Promise<OrderDetail> {
    const row = await this.findOne(storeId, reference);

    await this.fulfilment.changeStage({
      sellerOrderId: row.id,
      storeId,
      to,
      courier: options.courier,
      trackingNumber: options.trackingNumber,
      reason: options.reason,
    });

    return this.get(storeId, reference);
  }

  /** The stage change a delivery confirmation makes, for callers in-process. */
  confirmDelivery(input: {
    sellerOrderId: string;
    storeId: string;
    deliveredAt?: Date;
  }): Promise<StageChange> {
    return this.fulfilment.confirmDelivery(input);
  }

  private async findOne(
    storeId: string,
    reference: string,
  ): Promise<SellerOrderRow> {
    const row = await this.prisma.sellerOrder.findFirst({
      where: { storeId, order: { reference } },
      select: DETAIL_SELECT,
    });
    if (!row) throw new NotFoundException("That order could not be found.");
    return row;
  }

  /**
   * The seller's own store, read once per request rather than per order.
   *
   * `SellerOrder` carries a bare `storeId` with no relation to `Store`, so
   * this cannot come from the same query. Every order in the list belongs to
   * the one store, so one lookup serves all of them.
   */
  private async storeRef(storeId: string): Promise<StoreRef> {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, name: true, slug: true, logoUrl: true },
    });
    if (!store) throw new NotFoundException("Store not found.");
    return {
      id: store.id,
      name: store.name,
      username: store.slug,
      logoUrl: store.logoUrl,
    };
  }

  private toSummary(row: SellerOrderRow, store: StoreRef): OrderSummary {
    const currency = row.order.currency;
    const goods = row.items.reduce(
      (sum, item) =>
        sum + item.purchasePriceSnapshot.toNumber() * item.quantity,
      0,
    );
    // What the platform keeps out of this seller's charge, and how much of it
    // is the delivery it allocated rather than commission.
    const platformFee = row.payment?.platformFee.toNumber() ?? 0;
    const commission =
      commissionForLines(
        row.items.map((item) => ({
          quantity: item.quantity,
          perUnitMinor: Number(item.commissionPerUnitMinor),
        })),
      ) / 100;
    const delivery = Math.max(platformFee - commission, 0);
    const total = row.payment?.amount.toNumber() ?? goods + delivery;
    const thumbnail = snapshotOf(row.items[0]?.variantSnapshot);

    return {
      id: row.id,
      reference: row.order.reference ?? "",
      status: portalStage(stageOf(row)),
      paymentStatus: row.payment
        ? PAYMENT_STAGE[row.payment.status]
        : "PENDING",
      paymentMethod: row.order.paymentMethod === "COD" ? "COD" : "ONLINE",
      placedAt: row.order.createdAt.toISOString(),
      totals: {
        subtotal: money(goods, currency),
        deliveryFee: money(delivery, currency),
        platformFee: money(platformFee, currency),
        discount: money(0, currency),
        total: money(total, currency),
      },
      itemCount: row.items.length,
      store,
      thumbnailUrl: thumbnail?.imageUrl ?? null,
    };
  }

  private toItem(
    item: SellerOrderRow["items"][number],
    currency: string,
  ): OrderItem {
    const snapshot = snapshotOf(item.variantSnapshot);
    const unitPrice = item.purchasePriceSnapshot.toNumber();

    return {
      id: item.id,
      productId: snapshot?.productId ?? "",
      productSlug: snapshot?.productSlug ?? null,
      name: item.productNameSnapshot,
      variantName: snapshot?.name ?? null,
      sku: item.skuSnapshot,
      unitPrice: money(unitPrice, currency),
      quantity: item.quantity,
      lineTotal: money(unitPrice * item.quantity, currency),
      imageUrl: snapshot?.imageUrl ?? null,
    };
  }

  /**
   * The whole ladder, with a time against the stages the order has reached.
   *
   * Times come from the shipment's events, which are written as each stage
   * happens, rather than being guessed from the current stage. A seller
   * looking at a delivered order sees when it was packed and when it was
   * dispatched, not six copies of the same timestamp.
   */
  private toTimeline(
    row: SellerOrderRow,
    stage: SellerOrderStage,
  ): OrderTimelineEntry[] {
    const reachedAt = new Map<string, Date>([["NEW", row.order.createdAt]]);
    for (const event of row.shipment?.events ?? [])
      if (!reachedAt.has(event.status))
        reachedAt.set(event.status, event.occurredAt);

    const ladder: OrderTimelineEntry[] = STAGE_ORDER.map((step) => ({
      status: step,
      occurredAt: reachedAt.get(step)?.toISOString() ?? null,
      note: null,
    }));

    if (stage === "CANCELLED")
      ladder.push({
        status: "CANCELLED",
        occurredAt: (
          reachedAt.get("CANCELLED") ??
          row.order.cancelledAt ??
          row.order.createdAt
        ).toISOString(),
        note: cancellationReason(row),
      });

    return ladder;
  }
}

/**
 * A stage as the portal knows it.
 *
 * A returned order reads as cancelled there, because the portal has no stage
 * for a return. That is a narrowing of the truth rather than a loss of it: the
 * ledger holds the reversal, and the timeline holds the event.
 */
function portalStage(stage: SellerOrderStage): PortalStage {
  return stage === "RETURNED" ? "CANCELLED" : stage;
}

function snapshotOf(value: unknown): VariantSnapshot | null {
  return (value as VariantSnapshot | null) ?? null;
}

function cancellationEvent(row: SellerOrderRow) {
  return row.shipment?.events.find((entry) => entry.status === "CANCELLED");
}

function cancellationReason(row: SellerOrderRow): string {
  const details = cancellationEvent(row)?.details as { reason?: string } | null;
  return (
    details?.reason ?? row.order.cancelledReason ?? "Cancelled by the seller"
  );
}

/**
 * Money as the portal renders it, to the paisa.
 *
 * Exact rather than rounded to whole rupees. A commission of PKR 1 an item
 * makes the paisa meaningful, and a seller reading what they are owed should
 * see the figure the ledger holds.
 */
function money(amount: number, currency: string): Money {
  return {
    amount: amount.toFixed(2),
    currency: currency as Money["currency"],
  };
}
