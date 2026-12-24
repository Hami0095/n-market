import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import {
  LedgerDirection,
  Prisma,
  SellerInvoiceStatus,
  SellerPaymentStatus,
  type SellerInvoice,
  type SellerInvoiceLine,
} from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { BILLING_EVENT, BillingEventsService } from "./billing-events.service";
import {
  assertPeriod,
  invoiceNumber,
  isComplete,
  lastCompleteWeek,
  type BillingPeriod,
} from "./billing-period";
import { SellerBillingService } from "./seller-billing.service";

export type InvoiceWithLines = SellerInvoice & { lines: SellerInvoiceLine[] };

export class InvoicingError extends Error {}

/**
 * The ledger transaction kinds that belong on a seller's invoice.
 *
 * A charge and the reversal of a charge. Nothing else the ledger records is a
 * statement to the seller: a settlement, when that exists, moves money that
 * has already been billed.
 */
const BILLABLE_KINDS = ["COMMISSION_EARNED", "REVERSAL_COMMISSION_EARNED"];

/**
 * Seller invoices.
 *
 * An invoice **states** what the ledger already holds. Issuing one posts
 * nothing: the receivable was recognised when the delivery was confirmed, and
 * recording it again would charge the seller twice for one sale. Every line
 * points at the posting it states, and a posting can appear on at most one
 * invoice — which is what makes drafting repeatable.
 *
 * Nothing here is reachable by a seller. An invoice is produced from the
 * record, not requested.
 */
@Injectable()
export class SellerInvoicesService {
  private readonly logger = new Logger(SellerInvoicesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: SellerBillingService,
    private readonly events: BillingEventsService,
  ) {}

  /**
   * Drafts the invoice for a store and period.
   *
   * Re-drafting the same period is safe and is how a draft is brought up to
   * date: the invoice is found by (store, period), its lines are rebuilt from
   * the postings that are not already on another invoice, and the totals are
   * recomputed. An **issued** invoice is never re-drafted; the database
   * refuses to restate one.
   *
   * Carried-forward dues are read from what earlier issued invoices still
   * total. Unpaid dues are carried, not written off.
   */
  async draft(input: {
    storeId: string;
    period?: BillingPeriod;
    now?: Date;
  }): Promise<InvoiceWithLines> {
    const now = input.now ?? new Date();
    const profile = await this.billing.ensureProfile(input.storeId);
    const period =
      input.period ?? lastCompleteWeek(now, profile.settlementWeekday);

    assertPeriod(period);
    if (!isComplete(period, now))
      throw new BadRequestException(
        "That period has not finished, so there is nothing settled to bill for yet.",
      );

    const number = invoiceNumber(input.storeId, period);

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.sellerInvoice.findUnique({
          where: {
            storeId_periodStart_periodEnd: {
              storeId: input.storeId,
              periodStart: period.start,
              periodEnd: period.end,
            },
          },
          include: { lines: true },
        });

        if (existing?.status === SellerInvoiceStatus.ISSUED) return existing;
        if (existing?.status === SellerInvoiceStatus.VOID)
          throw new BadRequestException(
            `Invoice ${existing.number} was voided; draft a replacement for a different period or re-issue deliberately.`,
          );

        const invoice =
          existing ??
          (await tx.sellerInvoice.create({
            data: {
              profileId: profile.id,
              storeId: input.storeId,
              number,
              currency: profile.currency,
              periodStart: period.start,
              periodEnd: period.end,
              subtotalMinor: 0n,
              carriedForwardMinor: 0n,
              totalMinor: 0n,
            },
          }));

        // Rebuilt rather than appended to, so a re-draft states the period as
        // it now is instead of accumulating duplicates of what it already said.
        await tx.sellerInvoiceLine.deleteMany({
          where: { invoiceId: invoice.id },
        });

        const lines = await this.linesFor(tx, {
          storeId: input.storeId,
          currency: profile.currency,
          period,
          invoiceId: invoice.id,
        });

        if (lines.length)
          await tx.sellerInvoiceLine.createMany({ data: lines });

        const subtotalMinor = lines.reduce(
          (total, line) => total + BigInt(line.amountMinor),
          0n,
        );
        const carriedForwardMinor = await this.outstandingBefore(tx, {
          storeId: input.storeId,
          before: period.start,
        });

        return tx.sellerInvoice.update({
          where: { id: invoice.id },
          data: {
            subtotalMinor,
            carriedForwardMinor,
            totalMinor: subtotalMinor + carriedForwardMinor,
          },
          include: { lines: true },
        });
      },
      { timeout: 20_000, maxWait: 10_000 },
    );
  }

  /**
   * Issues a drafted invoice.
   *
   * After this the figures are fixed: a seller has been told what they owe,
   * and changing the numbers underneath them would leave them holding a
   * statement that no longer matches the record. A mistake is corrected by
   * voiding the invoice and issuing another.
   *
   * Issuing an already-issued invoice returns it rather than raising: a
   * retried job and a double-clicked button are the same instruction.
   */
  async issue(input: {
    invoiceId: string;
    issuedAt?: Date;
  }): Promise<InvoiceWithLines> {
    const issuedAt = input.issuedAt ?? new Date();

    return this.prisma.$transaction(async (tx) => {
      const invoice = await tx.sellerInvoice.findUniqueOrThrow({
        where: { id: input.invoiceId },
        include: { lines: true, profile: true },
      });

      if (invoice.status === SellerInvoiceStatus.ISSUED) return invoice;
      if (invoice.status === SellerInvoiceStatus.VOID)
        throw new BadRequestException(
          `Invoice ${invoice.number} was voided and cannot be issued.`,
        );

      const stated = invoice.lines.reduce(
        (total, line) => total + line.amountMinor,
        0n,
      );
      if (stated !== invoice.subtotalMinor)
        throw new InvoicingError(
          `Invoice ${invoice.number} states ${invoice.subtotalMinor} but its lines come to ${stated}`,
        );

      const dueAt = new Date(
        issuedAt.getTime() + invoice.profile.gracePeriodDays * 86_400_000,
      );

      const result = await tx.sellerInvoice.update({
        where: { id: invoice.id },
        data: { status: SellerInvoiceStatus.ISSUED, issuedAt, dueAt },
        include: { lines: true },
      });

      // Recorded inside the transaction, so an invoice cannot be issued
      // without the trail saying it was.
      await this.events.record({
        kind: BILLING_EVENT.INVOICE_ISSUED,
        storeId: result.storeId,
        occurredAt: issuedAt,
        client: tx,
        payload: {
          number: result.number,
          amountMinor: result.totalMinor,
          periodStart: result.periodStart,
          dueAt,
        },
      });

      return result;
    });
  }

  /**
   * Voids an invoice.
   *
   * The invoice stays, marked void and carrying its reason, rather than being
   * deleted. A seller who has been sent a statement should be able to find it
   * again and see that it was withdrawn.
   */
  async void(input: {
    invoiceId: string;
    reason: string;
    voidedAt?: Date;
  }): Promise<InvoiceWithLines> {
    if (!input.reason.trim())
      throw new BadRequestException("Say why the invoice is being voided.");

    const voided = await this.prisma.sellerInvoice.update({
      where: { id: input.invoiceId },
      data: {
        status: SellerInvoiceStatus.VOID,
        voidedAt: input.voidedAt ?? new Date(),
        voidReason: input.reason.trim(),
      },
      include: { lines: true },
    });

    await this.events.record({
      kind: BILLING_EVENT.INVOICE_VOIDED,
      storeId: voided.storeId,
      payload: { number: voided.number, reason: input.reason.trim() },
    });

    return voided;
  }

  /** A store's invoices, most recent period first. */
  async list(
    storeId: string,
    filter: { status?: SellerInvoiceStatus } = {},
  ): Promise<InvoiceWithLines[]> {
    return this.prisma.sellerInvoice.findMany({
      where: { storeId, ...(filter.status ? { status: filter.status } : {}) },
      include: { lines: true },
      orderBy: { periodStart: "desc" },
      take: 100,
    });
  }

  async byNumber(
    storeId: string,
    number: string,
  ): Promise<InvoiceWithLines | null> {
    return this.prisma.sellerInvoice.findFirst({
      where: { storeId, number },
      include: { lines: true },
    });
  }

  /**
   * The lines for a period: one per billable posting not already invoiced.
   *
   * A posting's amount is read from its entries against this seller's
   * receivable account — the debit less the credit — so a line always states
   * what the ledger actually recorded rather than a figure recomputed from the
   * order. A reversal nets negative, which is why a line may be negative.
   */
  private async linesFor(
    tx: Prisma.TransactionClient,
    input: {
      storeId: string;
      currency: string;
      period: BillingPeriod;
      invoiceId: string;
    },
  ): Promise<Prisma.SellerInvoiceLineCreateManyInput[]> {
    const transactions = await tx.ledgerTransaction.findMany({
      where: {
        kind: { in: BILLABLE_KINDS },
        currency: input.currency,
        occurredAt: { gte: input.period.start, lt: input.period.end },
        entries: {
          some: {
            account: { code: "SELLER_RECEIVABLE", storeId: input.storeId },
          },
        },
        // Not already stated on an invoice. The unique index on
        // `ledgerTransactionId` enforces this too; filtering here means a
        // re-draft skips them quietly rather than failing on a conflict.
        invoiceLines: { none: { invoiceId: { not: input.invoiceId } } },
      },
      include: {
        entries: {
          where: {
            account: { code: "SELLER_RECEIVABLE", storeId: input.storeId },
          },
          select: { direction: true, amountMinor: true },
        },
      },
      orderBy: { occurredAt: "asc" },
    });

    const lines: Prisma.SellerInvoiceLineCreateManyInput[] = [];

    for (const transaction of transactions) {
      const amountMinor = transaction.entries.reduce(
        (total, entry) =>
          total +
          (entry.direction === LedgerDirection.DEBIT
            ? entry.amountMinor
            : -entry.amountMinor),
        0n,
      );

      // A posting that nets to nothing against this seller says nothing to
      // them, and the database refuses a zero line.
      if (amountMinor === 0n) continue;

      const metadata = transaction.metadata as {
        sellerOrderId?: string;
      } | null;

      lines.push({
        invoiceId: input.invoiceId,
        description: describe(transaction.kind, transaction.description),
        amountMinor,
        sellerOrderId: metadata?.sellerOrderId ?? null,
        ledgerTransactionId: transaction.id,
      });
    }

    return lines;
  }

  /**
   * What is still outstanding on invoices issued before a date.
   *
   * The sum of each earlier invoice's **own** charge, less what has been
   * allocated to it from confirmed payments. Deliberately not the sum of
   * `totalMinor`: a total already contains what *it* carried forward, so
   * adding totals compounds — three weeks of PKR 1 would read as PKR 4 owed by
   * the third invoice. The own charge is the debt; the total is the running
   * statement of it.
   *
   * A credit period counts as the credit it is, reducing what is owed, which
   * is why the subtotals are summed signed rather than floored.
   */
  private async outstandingBefore(
    tx: Prisma.TransactionClient,
    input: { storeId: string; before: Date },
  ): Promise<bigint> {
    return this.outstandingFor(tx, {
      storeId: input.storeId,
      periodStart: { lt: input.before },
    });
  }

  /**
   * What a store owes right now across every issued invoice.
   *
   * One place, used both for the figure carried on to a new invoice and for
   * the credit standing shown to the seller, so the two can never disagree.
   */
  async outstanding(storeId: string): Promise<bigint> {
    return this.outstandingFor(this.prisma, { storeId });
  }

  private async outstandingFor(
    db: Prisma.TransactionClient | PrismaService,
    input: { storeId: string; periodStart?: Prisma.DateTimeFilter },
  ): Promise<bigint> {
    const where = {
      storeId: input.storeId,
      status: SellerInvoiceStatus.ISSUED,
      ...(input.periodStart ? { periodStart: input.periodStart } : {}),
    };

    const [charged, settled] = await Promise.all([
      db.sellerInvoice.aggregate({ where, _sum: { subtotalMinor: true } }),
      db.sellerPaymentAllocation.aggregate({
        where: {
          invoice: where,
          // A payment that has not been confirmed has not been received. Only
          // confirmed money reduces a debt; anything else would credit a
          // seller for a transfer nobody has seen.
          payment: { status: SellerPaymentStatus.CONFIRMED },
        },
        _sum: { amountMinor: true },
      }),
    ]);

    return (
      (charged._sum.subtotalMinor ?? 0n) - (settled._sum.amountMinor ?? 0n)
    );
  }

  /**
   * What is outstanding and already past its due date.
   *
   * Read per invoice rather than in aggregate, because "overdue" is a property
   * of each statement's own due date and a sum cannot carry one.
   */
  async overdue(storeId: string, asOf: Date = new Date()): Promise<bigint> {
    const invoices = await this.prisma.sellerInvoice.findMany({
      where: {
        storeId,
        status: SellerInvoiceStatus.ISSUED,
        dueAt: { lt: asOf },
      },
      select: {
        subtotalMinor: true,
        allocations: {
          where: { payment: { status: SellerPaymentStatus.CONFIRMED } },
          select: { amountMinor: true },
        },
      },
    });

    return invoices.reduce((total, invoice) => {
      const paid = invoice.allocations.reduce(
        (sum, allocation) => sum + allocation.amountMinor,
        0n,
      );
      const unpaid = invoice.subtotalMinor - paid;
      // A credit period is not an overdue debt. Netting it against another
      // week's arrears here would understate what is actually late.
      return total + (unpaid > 0n ? unpaid : 0n);
    }, 0n);
  }

  /** What is still owed on one invoice's own period. */
  async outstandingOn(invoiceId: string): Promise<bigint> {
    const invoice = await this.prisma.sellerInvoice.findUniqueOrThrow({
      where: { id: invoiceId },
      select: {
        subtotalMinor: true,
        allocations: {
          where: { payment: { status: { not: SellerPaymentStatus.REJECTED } } },
          select: { amountMinor: true },
        },
      },
    });

    const claimed = invoice.allocations.reduce(
      (sum, allocation) => sum + allocation.amountMinor,
      0n,
    );
    const own = invoice.subtotalMinor > 0n ? invoice.subtotalMinor : 0n;
    return own - claimed;
  }
}

function describe(kind: string, description: string): string {
  return kind === "REVERSAL_COMMISSION_EARNED"
    ? `Reversed: ${description}`
    : description;
}
