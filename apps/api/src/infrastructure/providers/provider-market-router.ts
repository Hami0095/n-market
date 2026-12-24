import type {
  CountryCode,
  CurrencyCode,
  PaymentMethodKind,
  PaymentProvider,
} from "./payment-provider.interface";
import type {
  PayoutDestination,
  PayoutProvider,
} from "./payout-provider.interface";

/**
 * Raised when no configured provider serves a market.
 *
 * Carries what was asked for, because the answer to this error is usually a
 * commercial decision — request a capability, add a provider, or stop selling
 * into the market — and whoever reads the log needs to know which market.
 */
export class MarketNotServedError extends Error {
  constructor(
    readonly direction: "COLLECTION" | "PAYOUT",
    readonly country: CountryCode,
    readonly currency: CurrencyCode,
  ) {
    super(
      `No configured provider can ${
        direction === "COLLECTION" ? "collect from" : "pay out to"
      } ${country} in ${currency}`,
    );
  }
}

export type CollectionQuery = {
  buyerCountry: CountryCode;
  currency: CurrencyCode;
  method: PaymentMethodKind;
};

export type PayoutQuery = {
  sellerCountry: CountryCode;
  currency: CurrencyCode;
};

/**
 * Chooses a provider per market, for each direction independently.
 *
 * This exists because provider reach is asymmetric and incomplete. Collection
 * and payout are resolved separately, so a market served for one and not the
 * other fails loudly on the side that is missing instead of appearing to work
 * until a seller asks to be paid.
 *
 * An unconfigured provider is never selected: a provider without credentials
 * cannot move money, and treating it as available would turn a deployment
 * mistake into an order that can never settle.
 */
export class ProviderMarketRouter {
  constructor(
    private readonly paymentProviders: readonly PaymentProvider[],
    private readonly payoutProviders: readonly PayoutProvider[],
  ) {}

  /** Every provider that could take this payment, best-supported first. */
  collectionCandidates(query: CollectionQuery): readonly PaymentProvider[] {
    const matches = this.paymentProviders.filter(
      (provider) =>
        provider.configured &&
        provider.capabilities.countries.includes(query.buyerCountry) &&
        provider.capabilities.currencies.includes(query.currency) &&
        provider.capabilities.methods.includes(query.method),
    );

    // Local rails authorise better and carry no FX, so they win when both are
    // available for the same market.
    return [...matches].sort(
      (a, b) =>
        Number(b.capabilities.localAcquiring) -
        Number(a.capabilities.localAcquiring),
    );
  }

  collectionProviderFor(query: CollectionQuery): PaymentProvider {
    const [provider] = this.collectionCandidates(query);
    if (!provider)
      throw new MarketNotServedError(
        "COLLECTION",
        query.buyerCountry,
        query.currency,
      );
    return provider;
  }

  /**
   * The provider and destination that can pay a seller in this market.
   *
   * A destination still awaiting an access request is not usable in
   * production, so it is not offered here.
   */
  payoutRouteFor(query: PayoutQuery): {
    provider: PayoutProvider;
    destination: PayoutDestination;
  } {
    for (const provider of this.payoutProviders) {
      if (!provider.configured) continue;
      const destination = provider.capabilities.destinations.find(
        (candidate) =>
          candidate.country === query.sellerCountry &&
          candidate.currency === query.currency &&
          !candidate.requiresAccessRequest,
      );
      if (destination) return { provider, destination };
    }

    throw new MarketNotServedError(
      "PAYOUT",
      query.sellerCountry,
      query.currency,
    );
  }

  /** True when this platform can both collect in a market and pay into it. */
  servesEndToEnd(country: CountryCode, currency: CurrencyCode): boolean {
    try {
      this.collectionProviderFor({
        buyerCountry: country,
        currency,
        method: "CARD",
      });
      this.payoutRouteFor({ sellerCountry: country, currency });
      return true;
    } catch (error) {
      if (error instanceof MarketNotServedError) return false;
      throw error;
    }
  }
}
