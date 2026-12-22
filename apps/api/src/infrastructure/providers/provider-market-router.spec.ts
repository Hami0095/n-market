import type {
  PaymentCapabilities,
  PaymentProvider,
} from "./payment-provider.interface";
import type { PayoutProvider } from "./payout-provider.interface";
import {
  MarketNotServedError,
  ProviderMarketRouter,
} from "./provider-market-router";
import { StripeConnectPayoutProvider } from "./stripe-connect-payout.provider";

/**
 * Routing money per market.
 *
 * The behaviour worth protecting: a provider without credentials is never
 * chosen, local rails beat cross-border when both reach a market, and a market
 * this platform cannot pay into fails on the payout side rather than looking
 * served because collection happens to work.
 */

function paymentProvider(
  name: string,
  capabilities: Partial<PaymentCapabilities> & { configured?: boolean } = {},
): PaymentProvider {
  const { configured = true, ...caps } = capabilities;
  return {
    name,
    configured,
    capabilities: {
      countries: ["PK"],
      currencies: ["PKR"],
      methods: ["CARD"],
      localAcquiring: false,
      ...caps,
    },
    createIntent: jest.fn(),
    verifyStatus: jest.fn(),
    refund: jest.fn(),
    verifyWebhook: jest.fn(),
  };
}

const NO_PAYOUT: readonly PayoutProvider[] = [];

describe("collection routing", () => {
  it("chooses a provider that serves the buyer's market", () => {
    const local = paymentProvider("local");
    const router = new ProviderMarketRouter([local], NO_PAYOUT);

    expect(
      router.collectionProviderFor({
        buyerCountry: "PK",
        currency: "PKR",
        method: "CARD",
      }),
    ).toBe(local);
  });

  it("prefers local acquiring over cross-border for the same market", () => {
    const crossBorder = paymentProvider("cross-border", {
      localAcquiring: false,
    });
    const local = paymentProvider("local-rails", { localAcquiring: true });
    const router = new ProviderMarketRouter([crossBorder, local], NO_PAYOUT);

    expect(
      router.collectionProviderFor({
        buyerCountry: "PK",
        currency: "PKR",
        method: "CARD",
      }).name,
    ).toBe("local-rails");
  });

  it("never chooses a provider without credentials", () => {
    const unconfigured = paymentProvider("unconfigured", {
      configured: false,
      localAcquiring: true,
    });
    const router = new ProviderMarketRouter([unconfigured], NO_PAYOUT);

    expect(() =>
      router.collectionProviderFor({
        buyerCountry: "PK",
        currency: "PKR",
        method: "CARD",
      }),
    ).toThrow(MarketNotServedError);
  });

  it("refuses a currency the provider cannot present, naming the market", () => {
    const router = new ProviderMarketRouter(
      [paymentProvider("pkr-only")],
      NO_PAYOUT,
    );

    expect(() =>
      router.collectionProviderFor({
        buyerCountry: "PK",
        currency: "EUR",
        method: "CARD",
      }),
    ).toThrow(/collect from PK in EUR/);
  });

  it("refuses a method the provider does not offer", () => {
    const router = new ProviderMarketRouter(
      [paymentProvider("card-only", { methods: ["CARD"] })],
      NO_PAYOUT,
    );

    expect(() =>
      router.collectionProviderFor({
        buyerCountry: "PK",
        currency: "PKR",
        method: "WALLET",
      }),
    ).toThrow(MarketNotServedError);
  });
});

describe("payout routing for an EEA platform", () => {
  // Credentials are irrelevant to what a provider can reach, and the router
  // must refuse an unconfigured one regardless. These tests assert reach, so
  // they read capabilities directly where that is the subject.
  const stripe = new StripeConnectPayoutProvider("IE");

  it("does not reach Pakistan, India or Bangladesh without an access request", () => {
    for (const country of ["PK", "IN", "BD"]) {
      const destination = stripe.capabilities.destinations.find(
        (candidate) => candidate.country === country,
      );
      expect(destination?.requiresAccessRequest).toBe(true);
    }
  });

  it("pays Pakistan by wire only, because PKR has no local bank method", () => {
    const pakistan = stripe.capabilities.destinations.find(
      (candidate) => candidate.country === "PK",
    );
    expect(pakistan?.rail).toBe("WIRE");
    expect(pakistan?.currency).toBe("PKR");
  });

  it("reaches South Asia without a request when sending from the US", () => {
    // Global Payouts is generally available from GB and US, so the gate is a
    // property of where the platform sits, not of the destination.
    const fromUs = new StripeConnectPayoutProvider("US");
    for (const country of ["PK", "IN", "BD"]) {
      const destination = fromUs.capabilities.destinations.find(
        (candidate) => candidate.country === country,
      );
      expect(destination?.requiresAccessRequest).toBe(false);
    }
  });

  it("reaches other EEA sellers directly", () => {
    const ireland = stripe.capabilities.destinations.find(
      (candidate) => candidate.country === "IE",
    );
    expect(ireland?.requiresAccessRequest).toBe(false);
  });

  it("reaches nothing cross-border when the platform sits outside the set", () => {
    const offshore = new StripeConnectPayoutProvider("PK");
    const reachable = offshore.capabilities.destinations.filter(
      (candidate) => !candidate.requiresAccessRequest,
    );
    expect(reachable).toHaveLength(0);
  });

  it("treats a market as unserved end to end when it cannot be paid into", () => {
    const router = new ProviderMarketRouter(
      [paymentProvider("collects-pkr", { localAcquiring: true })],
      [stripe],
    );

    // Collection works, payout does not. The market is not served.
    expect(
      router.collectionProviderFor({
        buyerCountry: "PK",
        currency: "PKR",
        method: "CARD",
      }).name,
    ).toBe("collects-pkr");
    expect(router.servesEndToEnd("PK", "PKR")).toBe(false);
    expect(() =>
      router.payoutRouteFor({ sellerCountry: "PK", currency: "PKR" }),
    ).toThrow(/pay out to PK in PKR/);
  });
});
