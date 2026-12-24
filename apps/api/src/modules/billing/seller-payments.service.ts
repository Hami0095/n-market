import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import {
  LedgerDirection,
  Prisma,
  SellerInvoiceStatus,
  SellerPaymentMethod,
  SellerPaymentStatus,
  type SellerPayment,
  type SellerPaymentAllocation,
} from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { LedgerService } from "../ledger/ledger.service";
import { BILLING_EVENT, BillingEventsService } from "./billing-events.service";
import { SellerBillingService } from "./seller-billing.service";
import { SellerInvoicesService } from "./seller-invoices.service";

export type PaymentWithAllocations = SellerPayment & {
  allocations: SellerPaymentAllocation[];
};

export class PaymentError extends Error {}

/** Prisma's interactive transactions default to five seconds, which is not
 * enough for a posting, several reads and a status change over a remote
 * database. Learned the hard way on the delivery path. */
const TRANSACTION_LIMITS = { timeout: 20_000, maxWait: 10_000 };

/**
 * What a seller pays the platform.
 *
 * Every method here is manual and offline — cash, a bank transfer, a wallet
 * transfer — because no provider is approved for collecting from sellers in
 * this corridor. There is no card, no mandate and no stored instrument, and
 * nothing in this module holds a credential of any kind.
 *
 * The rule the whole module is built around: **a payment reduces what a seller
 * owes only once somebody has confirmed the money arrived.** Recording one is
 * a claim. Confirming it is the event. Until then the ledger is untouched and
 * the seller still owes every paisa, because a platform that credits sellers
 * on the strength of a claim discovers the shortfall months later, in a
 * reconciliation nobody can unpick.
 */
@Injectable()
export class SellerPaymentsService {
  private readonly logger = new Logger(SellerPaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly billing: SellerBillingService,
    private readonly invoices: SellerInvoicesService,
    private readonly events: BillingEventsService,
  ) {}

  /**
   * Records a payment a seller says they have made.
   *
   * Pending, and worth nothing yet. The allocations are written now so that
   * what the money is *for* is recorded alongside the claim rather than
   * decided later by whoever happens to confirm it.
   *
   * Given no allocations, the payment is spread oldest invoice first: a seller
   * who pays without saying what for is paying down their arrears, which is
   * both the common intent and the reading that clears the overdue amount
   * soonest.
   */
  async record(input: {
    storeId: string;
    reference: string;
    method: SellerPaymentMethod;
    amountMinor: bigint;
    receivedAt: Date;
    externalReference?: string | null;
    note?: string | null;
    allocations?: Array<{ invoiceId: string; amountMinor: bigint }>;
  }): Promise<PaymentWithAllocations> {
    if (input.amountMinor <= 0n)
      throw new BadRequestException(
        "A payment is an amount of money that moved; it cannot be zero or negative.",
      );

    if (!input.reference.trim())
      throw new BadRequestException(
        "A payment needs a reference, so the same deposit cannot be recorded twice.",
      );

    const profile = await this.billing.ensureProfile(input.storeId);

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.sellerPayment.create({
        data: {
          profileId: profile.id,
          storeId: input.storeId,
          reference: input.reference.trim(),
          method: input.method,
          currency: profile.currency,
          amountMinor: input.amountMinor,
          receivedAt: input.receivedAt,
          externalReference: input.externalReference ?? null,
          note: input.note ?? null,
        },
      });

      const allocations =
        input.allocations ??
        (await this.spreadOldestFirst(tx, {
          storeId: input.storeId,
          amountMinor: input.amountMinor,
        }));

      await this.writeAllocations(tx, payment, allocations);

      await this.events.record({
        kind: BILLING_EVENT.PAYMENT_RECORDED,
        storeId: input.storeId,
        client: tx,
        payload: {
          reference: payment.reference,
          amountMinor: payment.amountMinor,
          method: payment.method,
        },
      });

      return tx.sellerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        include: { allocations: true },
      });
    }, TRANSACTION_LIMITS);
  }

  /**
   * Confirms that the money arrived, and records it in the ledger.
   *
   * This is the only thing in the system that reduces a seller's receivable by
   * payment, and it is deliberately one step: the posting and the status
   * change share a transaction, so there is no moment in which a payment reads
   * as confirmed without the posting that proves it, or the reverse. The
   * database refuses a `CONFIRMED` row with no `ledgerTransactionId` as well,
   * because a guard that lives only here is one stray update from being gone.
   *
   * Confirming twice returns the payment already confirmed. A retried job and
   * a double-clicked button are the same instruction.
   */
  async confirm(input: {
    paymentId: string;
    confirmedBy: string;
    confirmedAt?: Date;
  }): Promise<PaymentWithAllocations> {
    const confirmedAt = input.confirmedAt ?? new Date();

    // Resolved outside the transaction. Account lookup inside a transaction
    // that also holds a row lock is what blew the five-second limit on the
    // delivery path; there is no reason to repeat it here.
    const payment = await this.prisma.sellerPayment.findUniqueOrThrow({
      where: { id: input.paymentId },
      include: { allocations: true },
    });

    if (payment.status === SellerPaymentStatus.CONFIRMED) return payment;
    if (payment.status === SellerPaymentStatus.REJECTED)
      throw new BadRequestException(
        `Payment ${payment.reference} was rejected and cannot be confirmed; record a new one.`,
      );

    const receivable = await this.ledger.ensureAccount({
      code: "SELLER_RECEIVABLE",
      currency: payment.currency,
      storeId: payment.storeId,
    });
    const counterpart = await this.ledger.ensureAccount({
      code:
        payment.method === SellerPaymentMethod.WRITE_OFF
          ? "SELLER_DEBT_WRITE_OFF"
          : "PLATFORM_CASH",
      currency: payment.currency,
    });

    return this.prisma.$transaction(async (tx) => {
      // Locked for the length of the posting, so two confirmations of one
      // payment cannot both decide it is unconfirmed and both post.
      await tx.$queryRaw`SELECT "id" FROM "seller_payments" WHERE "id" = ${payment.id}::uuid FOR UPDATE`;

      const current = await tx.sellerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        include: { allocations: true },
      });
      if (current.status === SellerPaymentStatus.CONFIRMED) return current;

      const posting = await this.ledger.post(
        {
          // One key per payment, so a replay returns the posting already made
          // rather than crediting the seller a second time.
          idempotencyKey: `settlement:payment:${payment.id}`,
          kind:
            payment.method === SellerPaymentMethod.WRITE_OFF
              ? "SELLER_DEBT_WRITTEN_OFF"
              : "SELLER_PAYMENT_RECEIVED",
          currency: payment.currency,
          occurredAt: payment.receivedAt,
          description:
            payment.method === SellerPaymentMethod.WRITE_OFF
              ? `Seller debt written off (${payment.reference})`
              : `Payment received from seller (${payment.reference})`,
          lines: [
            // Cash in, or an expense taken, against the debt going down.
            {
              accountId: counterpart.id,
              direction: LedgerDirection.DEBIT,
              amountMinor: payment.amountMinor,
            },
            {
              accountId: receivable.id,
              direction: LedgerDirection.CREDIT,
              amountMinor: payment.amountMinor,
            },
          ],
          metadata: {
            sellerPaymentId: payment.id,
            reference: payment.reference,
            method: payment.method,
          },
        },
        tx,
      );

      const result = await tx.sellerPayment.update({
        where: { id: payment.id },
        data: {
          status: SellerPaymentStatus.CONFIRMED,
          confirmedAt,
          confirmedBy: input.confirmedBy,
          ledgerTransactionId: posting.id,
        },
        include: { allocations: true },
      });

      await this.events.record({
        kind: BILLING_EVENT.PAYMENT_CONFIRMED,
        storeId: payment.storeId,
        actorId: input.confirmedBy,
        occurredAt: confirmedAt,
        client: tx,
        payload: {
          reference: payment.reference,
          amountMinor: payment.amountMinor,
          method: payment.method,
        },
      });

      return result;
    }, TRANSACTION_LIMITS);
  }

  /**
   * Refuses a payment that never arrived.
   *
   * The row stays, carrying its reason. A seller who was told their transfer
   * was not found should be able to see that, rather than find the record
   * gone; and a claim that was made and refused is part of the history of the
   * account.
   */
  async reject(input: {
    paymentId: string;
    reason: string;
    rejectedAt?: Date;
  }): Promise<PaymentWithAllocations> {
    if (!input.reason.trim())
      throw new BadRequestException("Say why the payment is being rejected.");

    const payment = await this.prisma.sellerPayment.findUniqueOrThrow({
      where: { id: input.paymentId },
    });

    if (payment.status === SellerPaymentStatus.CONFIRMED)
      throw new BadRequestException(
        `Payment ${payment.reference} is confirmed. Reverse the posting and record a correction rather than rejecting it.`,
      );

    const rejected = await this.prisma.sellerPayment.update({
      where: { id: payment.id },
      data: {
        status: SellerPaymentStatus.REJECTED,
        rejectedAt: input.rejectedAt ?? new Date(),
        rejectionReason: input.reason.trim(),
      },
      include: { allocations: true },
    });

    await this.events.record({
      kind: BILLING_EVENT.PAYMENT_REJECTED,
      storeId: payment.storeId,
      payload: {
        reference: payment.reference,
        amountMinor: payment.amountMinor,
        reason: input.reason.trim(),
      },
    });

    return rejected;
  }

  /**
   * Reverses a confirmed payment: a transfer that bounced, or one applied to
   * the wrong seller.
   *
   * The original posting stays and a reversing one is added, so the ledger
   * records that the money arrived and then did not. Nothing is deleted and
   * nothing is edited; the payment keeps its confirmed status because it was,
   * at the time, confirmed.
   */
  async reverse(input: {
    paymentId: string;
    reason: string;
    occurredAt?: Date;
  }): Promise<void> {
    if (!input.reason.trim())
      throw new BadRequestException("Say why the payment is being reversed.");

    const payment = await this.prisma.sellerPayment.findUniqueOrThrow({
      where: { id: input.paymentId },
    });

    if (
      payment.status !== SellerPaymentStatus.CONFIRMED ||
      !payment.ledgerTransactionId
    )
      throw new BadRequestException(
        `Payment ${payment.reference} was never recorded in the ledger, so there is nothing to reverse.`,
      );

    await this.ledger.reverse({
      transactionId: payment.ledgerTransactionId,
      idempotencyKey: `settlement:payment:reversed:${payment.id}`,
      occurredAt: input.occurredAt ?? new Date(),
      reason: `payment from seller (${payment.reference}) — ${input.reason.trim()}`,
    });

    await this.events.record({
      kind: BILLING_EVENT.PAYMENT_REVERSED,
      storeId: payment.storeId,
      payload: {
        reference: payment.reference,
        amountMinor: payment.amountMinor,
        reason: input.reason.trim(),
      },
    });

    this.logger.warn(
      `Reversed seller payment ${payment.reference}: ${input.reason.trim()}`,
    );
  }

  /** A store's payments, most recently received first. */
  async list(storeId: string): Promise<PaymentWithAllocations[]> {
    return this.prisma.sellerPayment.findMany({
      where: { storeId },
      include: { allocations: true },
      orderBy: { receivedAt: "desc" },
      take: 100,
    });
  }

  async byReference(
    storeId: string,
    reference: string,
  ): Promise<PaymentWithAllocations | null> {
    return this.prisma.sellerPayment.findFirst({
      where: { storeId, reference },
      include: { allocations: true },
    });
  }

  /**
   * Writes the allocations for a payment, checking each against what the
   * invoice is actually owed.
   *
   * The database checks the sums too, by deferred constraint trigger. This
   * checks them first so the caller is told which invoice and which figure
   * were wrong, instead of being handed a trigger's message at commit.
   */
  private async writeAllocations(
    tx: Prisma.TransactionClient,
    payment: SellerPayment,
    allocations: Array<{ invoiceId: string; amountMinor: bigint }>,
  ): Promise<void> {
    if (!allocations.length) return;

    const total = allocations.reduce(
      (sum, allocation) => sum + allocation.amountMinor,
      0n,
    );
    if (total > payment.amountMinor)
      throw new PaymentError(
        `Payment ${payment.reference} is ${payment.amountMinor} but ${total} has been allocated from it`,
      );

    for (const allocation of allocations) {
      if (allocation.amountMinor <= 0n)
        throw new BadRequestException(
          "An allocation has to be a positive amount.",
        );

      const invoice = await tx.sellerInvoice.findUniqueOrThrow({
        where: { id: allocation.invoiceId },
        select: {
          id: true,
          number: true,
          storeId: true,
          status: true,
          currency: true,
        },
      });

      // Never trust an invoice id handed in from outside: paying down another
      // seller's statement would move a debt between two sets of books.
      if (invoice.storeId !== payment.storeId)
        throw new BadRequestException("That invoice belongs to another store.");

      if (invoice.status !== SellerInvoiceStatus.ISSUED)
        throw new BadRequestException(
          `Invoice ${invoice.number} has not been issued, so there is nothing owed on it yet.`,
        );

      if (invoice.currency !== payment.currency)
        throw new PaymentError(
          `Payment ${payment.reference} is in ${payment.currency} and invoice ${invoice.number} is in ${invoice.currency}`,
        );

      await tx.sellerPaymentAllocation.create({
        data: {
          paymentId: payment.id,
          invoiceId: allocation.invoiceId,
          amountMinor: allocation.amountMinor,
        },
      });
    }
  }

  /**
   * Spreads an amount over the oldest unpaid invoices first.
   *
   * Stops when the money runs out. Anything left over stays unallocated rather
   * than being forced on to an invoice: a seller who overpays has a credit, and
   * inventing an allocation for it would make the books say they paid a
   * statement that does not exist.
   */
  private async spreadOldestFirst(
    tx: Prisma.TransactionClient,
    input: { storeId: string; amountMinor: bigint },
  ): Promise<Array<{ invoiceId: string; amountMinor: bigint }>> {
    const invoices = await tx.sellerInvoice.findMany({
      where: { storeId: input.storeId, status: SellerInvoiceStatus.ISSUED },
      select: {
        id: true,
        subtotalMinor: true,
        allocations: {
          where: {
            payment: { status: { not: SellerPaymentStatus.REJECTED } },
          },
          select: { amountMinor: true },
        },
      },
      orderBy: { periodStart: "asc" },
    });

    const spread: Array<{ invoiceId: string; amountMinor: bigint }> = [];
    let remaining = input.amountMinor;

    for (const invoice of invoices) {
      if (remaining <= 0n) break;

      const claimed = invoice.allocations.reduce(
        (sum, allocation) => sum + allocation.amountMinor,
        0n,
      );
      const own = invoice.subtotalMinor > 0n ? invoice.subtotalMinor : 0n;
      const owed = own - claimed;
      if (owed <= 0n) continue;

      const amountMinor = owed < remaining ? owed : remaining;
      spread.push({ invoiceId: invoice.id, amountMinor });
      remaining -= amountMinor;
    }

    return spread;
  }
}
