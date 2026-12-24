import type {
  PaymentCapabilities,
  PaymentProvider,
} from "./payment-provider.interface";
import type { PayoutProvider } from "./payout-provider.interface";
import {
  MarketNotServedError,
  ProviderMarketRouter,
} from "./provider-market-router";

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

describe("payout routing", () => {
  /**
   * A disbursement provider that can reach nowhere without an access request.
   *
   * Stands in for the real situation this platform is in: collection works in
   * Pakistan, disbursement does not, and the router has to call that market
   * unserved rather than let it look served because money can come in.
   */
  function unreachablePayouts(): PayoutProvider {
    return {
      name: "needs-approval",
      configured: true,
      capabilities: {
        platformCountry: "SE",
        destinations: [
          {
            country: "PK",
            currency: "PKR",
            rail: "WIRE",
            requiredRecipientFields: ["nationalId"],
            requiresAccessRequest: true,
          },
        ],
      },
      createRecipient: jest.fn(),
      verifyRecipient: jest.fn(),
      sendPayout: jest.fn(),
      verifyPayoutStatus: jest.fn(),
    };
  }

  it("treats a market as unserved end to end when it cannot be paid into", () => {
    const router = new ProviderMarketRouter(
      [paymentProvider("collects-pkr", { localAcquiring: true })],
      [unreachablePayouts()],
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

  it("refuses every market when there is no disbursement provider at all", () => {
    const router = new ProviderMarketRouter(
      [paymentProvider("collects-pkr", { localAcquiring: true })],
      [],
    );

    expect(router.servesEndToEnd("PK", "PKR")).toBe(false);
  });
});
