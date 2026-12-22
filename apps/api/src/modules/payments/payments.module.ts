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
import { StripeConnectPayoutProvider } from "../../infrastructure/providers/stripe-connect-payout.provider";
import { StripePaymentProvider } from "../../infrastructure/providers/stripe-payment.provider";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

/** Where this platform holds its payout licence. Decides Stripe's reach. */
function platformCountry(): string {
  return process.env.PLATFORM_COUNTRY?.trim().toUpperCase() || "IE";
}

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
    case "stripe":
      return [new StripePaymentProvider()];
    case "mock":
      return [new MockPaymentProvider()];
    default:
      return [];
  }
}

/**
 * Which disbursement implementations are available to the router.
 *
 * Stripe is always listed, even without credentials. It reports
 * `configured: false` so the router will never select it, but its declared
 * capabilities are what let onboarding answer whether a seller's market can be
 * paid into at all — a question worth answering before a seller is accepted,
 * not after they ask where their money is.
 */
function payoutProviders(): PayoutProvider[] {
  const stripe = new StripeConnectPayoutProvider(platformCountry());
  return process.env.PAYMENT_PROVIDER?.trim() === "mock"
    ? [new MockPayoutProvider(), stripe]
    : [stripe];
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
