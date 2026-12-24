import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import {
  SellerBillingStatus,
  SettlementRunStatus,
  type Settlement,
} from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import {
  assertPeriod,
  isComplete,
  lastCompleteWeek,
  type BillingPeriod,
} from "./billing-period";
import { BILLING_EVENT, BillingEventsService } from "./billing-events.service";
import { SellerInvoicesService } from "./seller-invoices.service";

export type SettlementRunResult = {
  settlement: Settlement;
  /** Stores the run could not bill, and why. The run still completes. */
  failures: Array<{ storeId: string; reason: string }>;
};

/**
 * The weekly billing run.
 *
 * Drafts and issues one invoice per active seller for a completed week. It
 * posts nothing: every charge was recorded when the delivery was confirmed,
 * and the run only states what the ledger already holds.
 *
 * Deliberately **not** scheduled. Nothing in this repository starts it on a
 * timer, because a job that bills every seller on the platform is an
 * outward-facing action and adding a scheduler would make it a silent one. It
 * is a method, callable by an operator or by a job runner somebody configures
 * on purpose. See docs/payments/SETTLEMENT_FLOW.md.
 *
 * A run is identified by its period, with a unique index behind that, so
 * running the same week twice returns the first run rather than billing it
 * again.
 */
@Injectable()
export class SettlementRunService {
  private readonly logger = new Logger(SettlementRunService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: SellerInvoicesService,
    private readonly events: BillingEventsService,
  ) {}

  /**
   * Bills one completed week.
   *
   * One store failing does not stop the others. A run that abandoned the
   * remaining sellers because one had a bad row would leave a week half
   * billed, which is harder to reason about than a week billed with a listed
   * exception; the failures come back named, and that store's invoice can be
   * drafted again once the cause is fixed.
   */
  async runWeek(
    input: {
      period?: BillingPeriod;
      weekday?: number;
      currency?: string;
      now?: Date;
    } = {},
  ): Promise<SettlementRunResult> {
    const now = input.now ?? new Date();
    const currency = (input.currency ?? "PKR").toUpperCase();
    const period = input.period ?? lastCompleteWeek(now, input.weekday ?? 1);

    assertPeriod(period);
    if (!isComplete(period, now))
      throw new BadRequestException(
        "That week has not finished, so there is nothing settled to bill for yet.",
      );

    const existing = await this.prisma.settlement.findUnique({
      where: {
        periodStart_periodEnd_currency: {
          periodStart: period.start,
          periodEnd: period.end,
          currency,
        },
      },
    });

    // A completed run is the answer, not a reason to bill again.
    if (existing?.status === SettlementRunStatus.COMPLETED)
      return { settlement: existing, failures: [] };

    const settlement =
      existing ??
      (await this.prisma.settlement.create({
        data: {
          periodStart: period.start,
          periodEnd: period.end,
          currency,
        },
      }));

    const profiles = await this.prisma.sellerBillingProfile.findMany({
      where: { status: SellerBillingStatus.ACTIVE, currency },
      select: { storeId: true },
      orderBy: { createdAt: "asc" },
    });

    const failures: SettlementRunResult["failures"] = [];
    let invoiceCount = 0;
    let billedMinor = 0n;

    for (const profile of profiles) {
      try {
        const drafted = await this.invoices.draft({
          storeId: profile.storeId,
          period,
          now,
        });

        // A week in which a seller delivered nothing produces an invoice with
        // no lines. It is not issued: sending somebody a statement for nothing
        // is noise, and the empty draft is left behind as the record that the
        // week was looked at.
        if (drafted.lines.length === 0) continue;

        const issued = await this.invoices.issue({
          invoiceId: drafted.id,
          issuedAt: now,
        });

        await this.prisma.sellerInvoice.update({
          where: { id: issued.id },
          data: { settlementId: settlement.id },
        });

        invoiceCount += 1;
        // The period's own charge, not the total: a total carries earlier
        // weeks, and summing totals would make the run look as though it had
        // billed arrears again.
        billedMinor += issued.subtotalMinor;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        failures.push({ storeId: profile.storeId, reason });
        this.logger.error(
          `Settlement run ${settlement.id}: store ${profile.storeId} could not be billed — ${reason}`,
        );
      }
    }

    const completed = await this.prisma.settlement.update({
      where: { id: settlement.id },
      data: {
        status: SettlementRunStatus.COMPLETED,
        completedAt: new Date(),
        storeCount: profiles.length,
        invoiceCount,
        billedMinor,
      },
    });

    await this.events.record({
      kind: BILLING_EVENT.SETTLEMENT_RUN_COMPLETED,
      // Platform-wide, so no storeId: this is one event about the run, not one
      // per seller. The sellers get their own INVOICE_ISSUED events.
      payload: {
        settlementId: completed.id,
        periodStart: period.start,
        invoiceCount,
        billedMinor,
        failures: failures.length,
      },
    });

    this.logger.log(
      `Settlement run ${completed.id} billed ${invoiceCount} of ${profiles.length} sellers for ${period.start.toISOString()} to ${period.end.toISOString()}` +
        (failures.length ? `, ${failures.length} failed` : ""),
    );

    return { settlement: completed, failures };
  }

  /**
   * Marks a run as failed.
   *
   * For a run that could not finish at all — the database went away, or the
   * process was killed. A half-finished run is left RUNNING rather than
   * guessed at, and the invoices it did issue stay issued: they state postings
   * that really happened.
   */
  async markFailed(settlementId: string, reason: string): Promise<Settlement> {
    if (!reason.trim())
      throw new BadRequestException("Say why the run failed.");

    return this.prisma.settlement.update({
      where: { id: settlementId },
      data: {
        status: SettlementRunStatus.FAILED,
        failureReason: reason.trim(),
      },
    });
  }

  async list(limit = 50): Promise<Settlement[]> {
    return this.prisma.settlement.findMany({
      orderBy: { periodStart: "desc" },
      take: limit,
    });
  }
}
