import { Injectable, Logger } from "@nestjs/common";
import { LedgerDirection } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { toMinorUnits } from "../../infrastructure/providers/minor-units";
import {
  LedgerService,
  type LedgerClient,
  type PostedTransaction,
} from "../ledger/ledger.service";
import type { PostingLine } from "../ledger/posting";
import { commissionForLines } from "./commission-policy";

/** What the platform earns from one seller's part of one order. */
export type SellerOrderCommission = {
  sellerOrderId: string;
  storeId: string;
  currency: string;
  /** The per-item fee, summed over the items as they were sold. */
  commissionMinor: number;
  /** The delivery the platform allocated to this seller. */
  deliveryMinor: number;
  /** Both together: what the platform keeps out of this seller's charge. */
  platformFeeMinor: number;
};

export class CommissionSnapshotError extends Error {}

/**
 * What a seller owes the platform, and when the platform has earned it.
 *
 * Every figure here comes from a snapshot taken when the order was placed —
 * the per-item rate on each order item, and the platform fee on the seller's
 * payment. Nothing is recomputed from current configuration, so changing the
 * commission rate cannot restate a sale that already happened.
 */
@Injectable()
export class CommissionsService {
  private readonly logger = new Logger(CommissionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  /**
   * Works out what one seller order earned the platform.
   *
   * The commission comes from the item snapshots. The delivery share is what
   * is left of the payment's platform fee once commission is taken out, rather
   * than being recomputed by re-splitting the order: re-splitting could
   * disagree with what the buyer was actually charged, and the charge is the
   * authority.
   */
  async commissionFor(
    sellerOrderId: string,
    client?: LedgerClient,
  ): Promise<SellerOrderCommission> {
    const db = client ?? this.prisma;

    const sellerOrder = await db.sellerOrder.findUniqueOrThrow({
      where: { id: sellerOrderId },
      include: {
        items: { select: { quantity: true, commissionPerUnitMinor: true } },
        payment: { select: { platformFee: true } },
        order: { select: { currency: true } },
      },
    });

    if (!sellerOrder.payment)
      throw new CommissionSnapshotError(
        `Seller order ${sellerOrderId} has no payment, so there is no recorded platform fee to bill against`,
      );

    const currency = sellerOrder.order.currency;
    const platformFeeMinor = toMinorUnits(
      sellerOrder.payment.platformFee.toFixed(2),
      currency,
    );

    const commissionMinor = commissionForLines(
      sellerOrder.items.map((item) => ({
        quantity: item.quantity,
        perUnitMinor: Number(item.commissionPerUnitMinor),
      })),
    );

    if (commissionMinor > platformFeeMinor)
      throw new CommissionSnapshotError(
        `Seller order ${sellerOrderId} snapshots ${commissionMinor} of commission but only ${platformFeeMinor} was kept from the charge`,
      );

    return {
      sellerOrderId,
      storeId: sellerOrder.storeId,
      currency,
      commissionMinor,
      deliveryMinor: platformFeeMinor - commissionMinor,
      platformFeeMinor,
    };
  }

  /**
   * Records that the platform has earned its fee on a delivered seller order.
   *
   * Posted only on confirmed delivery. Under cash on delivery the courier
   * hands the buyer's money to the seller, so nothing here is platform cash:
   * what the posting records is the debt the seller now owes.
   *
   *   DEBIT   SELLER_RECEIVABLE     commission + delivery
   *   CREDIT  COMMISSION_REVENUE    commission
   *   CREDIT  DELIVERY_REVENUE      delivery
   *
   * Keyed on the seller order, so a delivery confirmed twice bills once.
   * Returns null when there is nothing to bill, rather than posting an empty
   * transaction.
   */
  async recordEarnedOnDelivery(
    sellerOrderId: string,
    occurredAt: Date,
    client?: LedgerClient,
  ): Promise<PostedTransaction | null> {
    const owed = await this.commissionFor(sellerOrderId, client);

    if (owed.platformFeeMinor === 0) {
      this.logger.log(
        `Seller order ${sellerOrderId} owes the platform nothing; no ledger entry posted`,
      );
      return null;
    }

    // Resolved on the base connection, deliberately not inside `client`.
    //
    // An account is reference data, not part of the financial event: one
    // created for a posting that then rolls back is an empty row with no
    // entries, which states nothing. Creating them inside the caller's
    // transaction would instead add up to six round trips to a path that is
    // holding a row lock, and against a remote database that is enough to
    // exceed the transaction timeout — which is how this was found.
    const receivable = await this.ledger.ensureAccount({
      code: "SELLER_RECEIVABLE",
      currency: owed.currency,
      storeId: owed.storeId,
    });

    const credits: PostingLine[] = [];

    if (owed.commissionMinor > 0) {
      const commissionRevenue = await this.ledger.ensureAccount({
        code: "COMMISSION_REVENUE",
        currency: owed.currency,
      });
      credits.push({
        accountId: commissionRevenue.id,
        direction: LedgerDirection.CREDIT,
        amountMinor: BigInt(owed.commissionMinor),
      });
    }

    if (owed.deliveryMinor > 0) {
      const deliveryRevenue = await this.ledger.ensureAccount({
        code: "DELIVERY_REVENUE",
        currency: owed.currency,
      });
      credits.push({
        accountId: deliveryRevenue.id,
        direction: LedgerDirection.CREDIT,
        amountMinor: BigInt(owed.deliveryMinor),
      });
    }

    return this.ledger.post(
      {
        idempotencyKey: commissionKey(sellerOrderId),
        kind: "COMMISSION_EARNED",
        currency: owed.currency,
        occurredAt,
        description: `Platform fee on delivered seller order ${sellerOrderId}`,
        metadata: {
          sellerOrderId,
          storeId: owed.storeId,
          commissionMinor: owed.commissionMinor,
          deliveryMinor: owed.deliveryMinor,
        },
        lines: [
          {
            accountId: receivable.id,
            direction: LedgerDirection.DEBIT,
            amountMinor: BigInt(owed.platformFeeMinor),
          },
          ...credits,
        ],
      },
      client,
    );
  }

  /**
   * Unwinds the fee on a seller order that was delivered and then returned.
   *
   * A reversal, not a deletion: the book keeps both the charge and its undoing
   * so the history shows what happened rather than a tidied version of it.
   * Returns null when nothing was ever billed.
   */
  async reverseOnReturn(
    sellerOrderId: string,
    reason: string,
    client?: LedgerClient,
  ): Promise<PostedTransaction | null> {
    const db = client ?? this.prisma;
    const earned = await db.ledgerTransaction.findUnique({
      where: { idempotencyKey: commissionKey(sellerOrderId) },
      select: { id: true },
    });
    if (!earned) return null;

    return this.ledger.reverse(
      {
        transactionId: earned.id,
        idempotencyKey: `commission:returned:${sellerOrderId}`,
        reason,
      },
      client,
    );
  }
}

/** One key per seller order, so a delivery confirmed twice bills once. */
function commissionKey(sellerOrderId: string): string {
  return `commission:earned:${sellerOrderId}`;
}
