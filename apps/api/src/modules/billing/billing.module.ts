import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import { LedgerModule } from "../ledger/ledger.module";
import { PaymentsModule } from "../payments/payments.module";
import { AdminBillingController } from "./admin-billing.controller";
import { BillingConsentService } from "./billing-consent.service";
import { BillingEventsService } from "./billing-events.service";
import { BillingNotificationsService } from "./billing-notifications.service";
import { BillingSchedulerService } from "./billing-scheduler.service";
import { ReconciliationService } from "./reconciliation.service";
import { SellerBillingController } from "./seller-billing.controller";
import { SellerBillingService } from "./seller-billing.service";
import { SellerCreditService } from "./seller-credit.service";
import { SellerInvoicesService } from "./seller-invoices.service";
import { SellerPaymentsService } from "./seller-payments.service";
import { SellerPayoutsService } from "./seller-payouts.service";
import { SellerTradingStatusService } from "./seller-trading-status.service";
import { SettlementRunService } from "./settlement-run.service";

/**
 * Seller billing and settlement.
 *
 * Two controllers, split by who may write. The seller-facing one is read-only:
 * an invoice is produced from the record by the settlement run, and a payment
 * is recognised when somebody with authority confirms the money arrived.
 * Neither is something a request from the person being billed should be able
 * to assert. The admin controller holds every write, behind `Role.ADMIN`.
 *
 * `ScheduleModule.forRoot()` registers the cron runtime; the jobs themselves
 * do nothing unless `BILLING_SCHEDULER_ENABLED` is `true`, so importing this
 * module never starts billing anybody by itself.
 */
@Module({
  imports: [
    AuthModule,
    DelegationModule,
    LedgerModule,
    PaymentsModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [SellerBillingController, AdminBillingController],
  providers: [
    SellerBillingService,
    SellerInvoicesService,
    SellerPaymentsService,
    SellerPayoutsService,
    SellerCreditService,
    SettlementRunService,
    ReconciliationService,
    BillingEventsService,
    BillingConsentService,
    BillingNotificationsService,
    BillingSchedulerService,
    SellerTradingStatusService,
  ],
  exports: [
    SellerBillingService,
    SellerInvoicesService,
    SellerPaymentsService,
    SellerPayoutsService,
    SellerCreditService,
    SettlementRunService,
    ReconciliationService,
    BillingEventsService,
    BillingConsentService,
    SellerTradingStatusService,
  ],
})
export class BillingModule {}
