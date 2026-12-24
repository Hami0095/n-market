import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import { LedgerModule } from "../ledger/ledger.module";
import { SellerBillingController } from "./seller-billing.controller";
import { SellerBillingService } from "./seller-billing.service";
import { SellerCreditService } from "./seller-credit.service";
import { SellerInvoicesService } from "./seller-invoices.service";
import { SellerPaymentsService } from "./seller-payments.service";
import { SettlementRunService } from "./settlement-run.service";

/**
 * Seller billing and settlement: terms, invoices, payments and the weekly run.
 *
 * The controller is read-only. Drafting, issuing, voiding, recording a payment
 * and confirming one are application services with no route: an invoice is
 * produced from the record by the settlement run, and a payment is recognised
 * when somebody with authority confirms the money arrived — neither is
 * something a request from the seller being billed should be able to assert.
 */
@Module({
  imports: [AuthModule, DelegationModule, LedgerModule],
  controllers: [SellerBillingController],
  providers: [
    SellerBillingService,
    SellerInvoicesService,
    SellerPaymentsService,
    SellerCreditService,
    SettlementRunService,
  ],
  exports: [
    SellerBillingService,
    SellerInvoicesService,
    SellerPaymentsService,
    SellerCreditService,
    SettlementRunService,
  ],
})
export class BillingModule {}
