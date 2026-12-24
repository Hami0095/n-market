import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { MockPaymentProvider } from "../../infrastructure/providers/mock-payment-provider";
import { MockPayoutProvider } from "../../infrastructure/providers/mock-payout-provider";
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
} from "../../infrastructure/providers/payment-provider.interface";
import {
  PAYOUT_PROVIDER,
  type PayoutProvider,
} from "../../infrastructure/providers/payout-provider.interface";
import { ProviderMarketRouter } from "../../infrastructure/providers/provider-market-router";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

/**
 * Which collection implementations are available to the router.
 *
 * `PAYMENT_PROVIDER=mock` is the explicit opt-in to local simulation; the mock
 * never reports a payment as PAID, so a developer without credentials gets an
 * order that stays PENDING rather than a storefront that dispatches against
 * money which never arrived.
 *
 * With no provider named, the list is empty on purpose. The router then
 * refuses every market by name instead of quietly falling back to a simulation
 * — an unconfigured production deployment should fail at the first checkout,
 * loudly, not take orders it cannot collect.
 */
function collectionProviders(): PaymentProvider[] {
  switch (process.env.PAYMENT_PROVIDER?.trim()) {
    case "mock":
      return [new MockPaymentProvider()];
    default:
      return [];
  }
}

/**
 * Which disbursement implementations are available to the router.
 *
 * Empty with no provider named, so the router refuses every market by name
 * rather than quietly implying a seller can be paid. Sellers are settled
 * through the ledger and the weekly settlement run; a disbursement provider is
 * added here only once one is actually approved for this corridor.
 */
function payoutProviders(): PayoutProvider[] {
  return process.env.PAYMENT_PROVIDER?.trim() === "mock"
    ? [new MockPayoutProvider()]
    : [];
}

@Module({
  imports: [AuthModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    {
      provide: PAYMENT_PROVIDER,
      useFactory: collectionProviders,
    },
    {
      provide: PAYOUT_PROVIDER,
      useFactory: payoutProviders,
    },
    {
      provide: ProviderMarketRouter,
      useFactory: (
        payments: PaymentProvider[],
        payouts: PayoutProvider[],
      ): ProviderMarketRouter => new ProviderMarketRouter(payments, payouts),
      inject: [PAYMENT_PROVIDER, PAYOUT_PROVIDER],
    },
  ],
  exports: [
    PaymentsService,
    ProviderMarketRouter,
    PAYMENT_PROVIDER,
    PAYOUT_PROVIDER,
  ],
})
export class PaymentsModule {}
