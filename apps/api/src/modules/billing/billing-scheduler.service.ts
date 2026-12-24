import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { BillingNotificationsService } from "./billing-notifications.service";
import { ReconciliationService } from "./reconciliation.service";
import { SettlementRunService } from "./settlement-run.service";

/**
 * Whether the scheduled jobs run at all.
 *
 * **Off unless `BILLING_SCHEDULER_ENABLED` is exactly `true`.** A job that
 * bills every seller on the platform must not start simply because somebody
 * ran the API on their laptop, or because a second instance came up behind a
 * load balancer. Opting in is one environment variable; opting out by accident
 * should not be possible.
 */
function schedulerEnabled(): boolean {
  return process.env.BILLING_SCHEDULER_ENABLED === "true";
}

/**
 * The timed jobs: bill the week, chase reconciliation, send what is pending.
 *
 * Each one is a thin wrapper that logs and delegates. None of them contains
 * business logic, because a rule that only runs on a timer is a rule nobody
 * can test — the services they call are each covered on their own.
 *
 * Every job is safe to run twice. The settlement run is keyed on its period by
 * a unique index, and notifications are marked only after they are sent, so a
 * second instance or a restart mid-job repeats work rather than duplicating
 * money.
 */
@Injectable()
export class BillingSchedulerService {
  private readonly logger = new Logger(BillingSchedulerService.name);

  constructor(
    private readonly settlement: SettlementRunService,
    private readonly notifications: BillingNotificationsService,
    private readonly reconciliation: ReconciliationService,
  ) {}

  /**
   * Bills last week, early on Monday morning UTC.
   *
   * After the week has closed, not as it closes: a delivery confirmed at
   * 23:59 on Sunday belongs to that week, and billing at midnight would race
   * it.
   */
  @Cron("0 2 * * 1", { name: "billing:weekly-settlement" })
  async runWeeklySettlement(): Promise<void> {
    if (!schedulerEnabled()) return;

    try {
      const result = await this.settlement.runWeek();
      this.logger.log(
        `Weekly settlement ${result.settlement.id}: ${result.settlement.invoiceCount} invoice(s) issued, ${result.failures.length} failure(s)`,
      );
    } catch (error) {
      // Swallowed, because an unhandled rejection in a cron handler takes the
      // process down and a billing run failing must not stop the marketplace
      // from taking orders.
      this.logger.error(
        `Weekly settlement failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Sends anything a seller has not been told about yet. */
  @Cron("*/15 * * * *", { name: "billing:notifications" })
  async sendNotifications(): Promise<void> {
    if (!schedulerEnabled()) return;

    try {
      const sent = await this.notifications.dispatch();
      if (sent.length)
        this.logger.log(`Sent ${sent.length} billing notification(s)`);
    } catch (error) {
      this.logger.error(
        `Billing notifications failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Checks the books against themselves once a day, and shouts if they differ.
   *
   * It reports and never adjusts. A job that quietly corrected the ledger to
   * agree with the invoices would hide exactly the fault it exists to find.
   */
  @Cron("0 3 * * *", { name: "billing:reconciliation" })
  async checkReconciliation(): Promise<void> {
    if (!schedulerEnabled()) return;

    try {
      const trial = await this.reconciliation.trialBalance();
      if (!trial.balanced)
        this.logger.error(
          `TRIAL BALANCE DOES NOT BALANCE in ${trial.currency}: debits ${trial.debitsMinor}, credits ${trial.creditsMinor}`,
        );

      const discrepancies = await this.reconciliation.discrepancies();
      for (const row of discrepancies)
        this.logger.error(
          `Store ${row.storeId} does not reconcile: ledger ${row.ledgerMinor}, invoiced ${row.invoicedMinor}, uninvoiced ${row.uninvoicedMinor}`,
        );
    } catch (error) {
      this.logger.error(
        `Reconciliation check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
