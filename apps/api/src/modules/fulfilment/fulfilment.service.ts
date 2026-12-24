import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { CommissionsService } from "../commissions/commissions.service";

/**
 * Which status a seller order may move to from the one it is in.
 *
 * Stated as data rather than as a chain of ifs, so the set of legal moves can
 * be read in one place. Anything not listed is refused — including a move from
 * a terminal status, which is what stops a delivered order being delivered
 * again and billed twice at the business level, before idempotency has to
 * catch it at the ledger level.
 */
const ALLOWED_TRANSITIONS: Readonly<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  CONFIRMED: [OrderStatus.FULFILLED, OrderStatus.CANCELLED],
  FULFILLED: [OrderStatus.REFUNDED],
  CANCELLED: [],
  REFUNDED: [],
};

export type TransitionResult = {
  sellerOrderId: string;
  status: OrderStatus;
  /** The ledger transaction this transition posted, if it posted one. */
  ledgerTransactionId: string | null;
};

/**
 * Moving a seller's part of an order through its lifecycle.
 *
 * Delivery is the event that earns the platform its fee, so the status change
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

  /**
   * Confirms that a seller delivered their part of an order.
   *
   * `storeId` is the store the caller is acting for, and it is checked against
   * the seller order rather than trusted: a seller must not be able to confirm
   * a delivery, and so bill a commission, on someone else's order.
   */
  async confirmDelivery(input: {
    sellerOrderId: string;
    storeId: string;
    deliveredAt?: Date;
  }): Promise<TransitionResult> {
    return this.transition({
      ...input,
      to: OrderStatus.FULFILLED,
      occurredAt: input.deliveredAt ?? new Date(),
    });
  }

  /**
   * Records that a delivered seller order came back.
   *
   * Reverses the fee the delivery earned. The original posting stays in the
   * book: the history shows that the platform billed and then unbilled, which
   * is what a seller querying their statement needs to see.
   */
  async recordReturn(input: {
    sellerOrderId: string;
    storeId: string;
    reason: string;
    returnedAt?: Date;
  }): Promise<TransitionResult> {
    return this.transition({
      sellerOrderId: input.sellerOrderId,
      storeId: input.storeId,
      to: OrderStatus.REFUNDED,
      reason: input.reason,
      occurredAt: input.returnedAt ?? new Date(),
    });
  }

  private async transition(input: {
    sellerOrderId: string;
    storeId: string;
    to: OrderStatus;
    occurredAt: Date;
    reason?: string;
  }): Promise<TransitionResult> {
    return this.prisma.$transaction(async (tx) => {
      // Locked for the length of the transaction, so two confirmations
      // arriving together cannot both read PENDING and both proceed.
      const [sellerOrder] = await tx.$queryRaw<
        Array<{ id: string; storeId: string; status: OrderStatus }>
      >`
        SELECT "id", "storeId", "status"
          FROM "seller_orders"
         WHERE "id" = ${input.sellerOrderId}::uuid
           FOR UPDATE
      `;

      if (!sellerOrder)
        throw new NotFoundException("That order could not be found.");

      if (sellerOrder.storeId !== input.storeId)
        throw new ForbiddenException("That order belongs to another store.");

      if (!ALLOWED_TRANSITIONS[sellerOrder.status].includes(input.to))
        throw new BadRequestException(
          `An order that is ${sellerOrder.status.toLowerCase()} cannot be marked ${input.to.toLowerCase()}.`,
        );

      await tx.sellerOrder.update({
        where: { id: input.sellerOrderId },
        data: { status: input.to },
      });

      const posted =
        input.to === OrderStatus.FULFILLED
          ? await this.commissions.recordEarnedOnDelivery(
              input.sellerOrderId,
              input.occurredAt,
              tx,
            )
          : await this.commissions.reverseOnReturn(
              input.sellerOrderId,
              input.reason ?? "Order returned after delivery",
              tx,
            );

      return {
        sellerOrderId: input.sellerOrderId,
        status: input.to,
        ledgerTransactionId: posted?.id ?? null,
      };
    });
  }
}
