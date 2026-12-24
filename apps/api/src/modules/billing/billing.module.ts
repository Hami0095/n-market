import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import { SellerBillingController } from "./seller-billing.controller";
import { SellerBillingService } from "./seller-billing.service";
import { SellerInvoicesService } from "./seller-invoices.service";

/**
 * Seller billing: terms, invoices and the lines that state the ledger.
 *
 * The controller is read-only. Drafting, issuing and voiding are application
 * services with no route, because an invoice is produced from the record by a
 * settlement run rather than requested by whoever it bills.
 */
@Module({
  imports: [AuthModule, DelegationModule],
  controllers: [SellerBillingController],
  providers: [SellerBillingService, SellerInvoicesService],
  exports: [SellerBillingService, SellerInvoicesService],
})
export class BillingModule {}
