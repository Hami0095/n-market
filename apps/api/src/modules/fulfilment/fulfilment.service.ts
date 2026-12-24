import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus, type Prisma } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { CommissionsService } from "../commissions/commissions.service";
import {
  ALLOWED_STAGES,
  requiresTracking,
  restocks,
  shipmentStatusForStage,
  stageOf,
  statusForStage,
  type SellerOrderStage,
} from "./seller-order-stage";

/**
 * How long the stage change may hold its transaction open.
 *
 * Prisma allows five seconds by default, and against a managed database every
 * statement in here is a network round trip. A delivery confirmation does the
 * lock, the stage change, the consignment, its event and the ledger posting,
 * and five seconds is not enough for that on a slow connection — the
 * transaction expires mid-way and the seller sees a 500 on the one action that
 * bills them.
 *
 * `maxWait` is how long to queue for a connection before giving up, which is
 * separate from how long the work itself may take.
 */
const TRANSACTION_LIMITS = { timeout: 20_000, maxWait: 10_000 } as const;

export type StageChange = {
  sellerOrderId: string;
  stage: SellerOrderStage;
  /** The ledger transaction this change posted, if it posted one. */
  ledgerTransactionId: string | null;
};

export type StageChangeInput = {
  sellerOrderId: string;
  /** The store the caller is acting for. Checked, never trusted. */
  storeId: string;
  to: SellerOrderStage;
  courier?: string | null;
  trackingNumber?: string | null;
  reason?: string | null;
  /** When it happened in the business. Defaults to now. */
  occurredAt?: Date;
};

/**
 * Moving a seller's part of an order through its lifecycle.
 *
 * Delivery is the event that earns the platform its fee, so the stage change
 * and the ledger posting happen in one database transaction. If the posting
 * fails the order is not delivered either; there is no state in which a seller
 * has been marked delivered but never billed, or billed for a delivery that
 * was not recorded.
 */
@Injectable()
export class FulfilmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commissions: CommissionsService,
  ) {}

  /** Confirms that a seller delivered their part of an order. */
  confirmDelivery(input: {
    sellerOrderId: string;
    storeId: string;
    deliveredAt?: Date;
  }): Promise<StageChange> {
    return this.changeStage({
      sellerOrderId: input.sellerOrderId,
      storeId: input.storeId,
      to: "DELIVERED",
      occurredAt: input.deliveredAt,
    });
  }

  /**
   * Records that a delivered seller order came back.
   *
   * Reverses the fee the delivery earned, leaving the original posting in the
   * book: a statement should show that the platform billed and then unbilled,
   * not a history where the charge never existed.
   *
   * Not reachable from the seller endpoint. A return is settled by support,
   * and a seller marking their own order returned would be unwinding a bill
   * they are the one paying.
   */
  recordReturn(input: {
    sellerOrderId: string;
    storeId: string;
    reason: string;
    returnedAt?: Date;
  }): Promise<StageChange> {
    return this.changeStage({
      sellerOrderId: input.sellerOrderId,
      storeId: input.storeId,
      to: "RETURNED",
      reason: input.reason,
      occurredAt: input.returnedAt,
    });
  }

  async changeStage(input: StageChangeInput): Promise<StageChange> {
    if (requiresTracking(input.to) && !input.trackingNumber?.trim())
      throw new BadRequestException(
        "A tracking number is needed to mark an order dispatched.",
      );

    const occurredAt = input.occurredAt ?? new Date();

    return this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, input.sellerOrderId);

      if (current.storeId !== input.storeId)
        throw new ForbiddenException("That order belongs to another store.");

      const sellerOrder = await tx.sellerOrder.findUniqueOrThrow({
        where: { id: input.sellerOrderId },
        select: {
          completedAt: true,
          shipment: { select: { id: true, status: true } },
          items: { select: { variantId: true, quantity: true } },
        },
      });

      const from = stageOf({
        status: current.status,
        completedAt: sellerOrder.completedAt,
        shipment: sellerOrder.shipment,
      });

      if (!ALLOWED_STAGES[from].includes(input.to))
        throw new BadRequestException(
          `An order that is ${label(from)} cannot be marked ${label(input.to)}.`,
        );

      const nextStatus = statusForStage(input.to);
      await tx.sellerOrder.update({
        where: { id: input.sellerOrderId },
        data: {
          ...(nextStatus ? { status: nextStatus } : {}),
          completedAt: input.to === "COMPLETED" ? occurredAt : undefined,
        },
      });

      await this.recordShipment(tx, {
        sellerOrderId: input.sellerOrderId,
        shipmentId: sellerOrder.shipment?.id ?? null,
        stage: input.to,
        courier: input.courier ?? null,
        trackingNumber: input.trackingNumber ?? null,
        reason: input.reason ?? null,
        occurredAt,
      });

      if (restocks(input.to))
        for (const item of sellerOrder.items)
          await tx.inventory.updateMany({
            where: { variantId: item.variantId },
            data: { quantity: { increment: item.quantity } },
          });

      const posted =
        input.to === "DELIVERED"
          ? await this.commissions.recordEarnedOnDelivery(
              input.sellerOrderId,
              occurredAt,
              tx,
            )
          : input.to === "RETURNED"
            ? await this.commissions.reverseOnReturn(
                input.sellerOrderId,
                input.reason ?? "Order returned after delivery",
                tx,
              )
            : null;

      return {
        sellerOrderId: input.sellerOrderId,
        stage: input.to,
        ledgerTransactionId: posted?.id ?? null,
      };
    }, TRANSACTION_LIMITS);
  }

  /**
   * Reads the row and holds it for the rest of the transaction.
   *
   * Without the lock two confirmations arriving together would both read the
   * old stage and both find their move legal.
   */
  private async lock(
    tx: Prisma.TransactionClient,
    sellerOrderId: string,
  ): Promise<{ id: string; storeId: string; status: OrderStatus }> {
    const [row] = await tx.$queryRaw<
      Array<{ id: string; storeId: string; status: OrderStatus }>
    >`
      SELECT "id", "storeId", "status"
        FROM "seller_orders"
       WHERE "id" = ${sellerOrderId}::uuid
         FOR UPDATE
    `;
    if (!row) throw new NotFoundException("That order could not be found.");
    return row;
  }

  /**
   * Keeps the consignment and its history in step with the stage.
   *
   * The shipment is created when the order is accepted, so that every stage
   * after that has somewhere to record itself. Its events are what the portal
   * renders as a timeline, so a stage with no event would be a gap a seller
   * cannot explain.
   */
  private async recordShipment(
    tx: Prisma.TransactionClient,
    input: {
      sellerOrderId: string;
      shipmentId: string | null;
      stage: SellerOrderStage;
      courier: string | null;
      trackingNumber: string | null;
      reason: string | null;
      occurredAt: Date;
    },
  ): Promise<void> {
    const status = shipmentStatusForStage(input.stage);
    if (!status) return;

    const carrier = input.courier?.trim() || undefined;
    const trackingNumber = input.trackingNumber?.trim() || undefined;

    const shipmentId =
      input.shipmentId ??
      (
        await tx.shipment.create({
          data: {
            sellerOrderId: input.sellerOrderId,
            status,
            carrier,
            trackingNumber,
          },
          select: { id: true },
        })
      ).id;

    if (input.shipmentId)
      await tx.shipment.update({
        where: { id: shipmentId },
        data: { status, carrier, trackingNumber },
      });

    await tx.shipmentEvent.create({
      data: {
        shipmentId,
        status: input.stage,
        occurredAt: input.occurredAt,
        details: input.reason ? { reason: input.reason } : undefined,
      },
    });
  }
}

function label(stage: SellerOrderStage): string {
  return stage.toLowerCase();
}
