export const PAYMENT_PROVIDER = "PAYMENT_PROVIDER";

/**
 * An ISO 3166-1 alpha-2 country code: where a buyer or a seller is, never
 * where this server happens to run.
 */
export type CountryCode = string;

/** An ISO 4217 currency code, upper case. */
export type CurrencyCode = string;

/**
 * An amount of money as a fixed-point decimal string.
 *
 * Never a `number`. Orders persist `Decimal(12, 2)` and a float cannot hold
 * those values exactly; a cent lost to binary rounding is a cent that has to
 * be reconciled by hand later.
 */
export type Money = {
  amount: string;
  currency: CurrencyCode;
};

export type PaymentMethodKind = "CARD" | "WALLET" | "BANK_TRANSFER" | "COD";

/**
 * What a collection provider can actually do, by market.
 *
 * Declared rather than assumed, because provider reach is not uniform: a
 * provider may be able to take a buyer's money in one country and be unable
 * to take it in the next. The router reads this instead of hard-coding a
 * provider name per market.
 */
export type PaymentCapabilities = {
  /** Buyer countries this provider can collect from. */
  readonly countries: readonly CountryCode[];
  /** Presentment currencies this provider can charge in. */
  readonly currencies: readonly CurrencyCode[];
  readonly methods: readonly PaymentMethodKind[];
  /**
   * True when the provider settles through local rails in the buyer's
   * country rather than as a cross-border international charge. Cross-border
   * acceptance works but authorises materially worse and carries FX, so this
   * is worth knowing at routing time.
   */
  readonly localAcquiring: boolean;
};

/**
 * Where a charge's funds go, when they go somewhere other than the platform.
 *
 * Both figures are computed on the server from what the order records. Neither
 * is ever taken from a request: a client that could name the destination could
 * redirect a seller's earnings, and a client that could name the fee could set
 * it to zero.
 */
export type ChargeDestination = {
  /** The connected account receiving this charge, as the provider ids it. */
  accountId: string;
  /** What the platform keeps out of the charge, as a decimal string. */
  applicationFee: string;
};

export type PaymentIntentRequest = {
  orderId: string;
  money: Money;
  /** Where the buyer is, which decides whether this provider may be used. */
  buyerCountry: CountryCode;
  method: PaymentMethodKind;
  /**
   * Distinguishes this charge from the others on the same order.
   *
   * An order spanning several sellers is several charges, so the idempotency
   * key cannot be the order alone or they would collide and the buyer would be
   * charged once for a basket they ordered twice over.
   */
  attemptKey: string;
  /**
   * Set to route the charge to a connected account. Absent means the funds
   * stay on the platform balance, which is how a seller without a usable
   * connected account is still sold for.
   */
  destination?: ChargeDestination;
};

export type PaymentIntentResult = {
  /** The provider's own reference, persisted on PaymentTransaction. */
  providerReference: string;
  status: "PENDING";
  /**
   * What the client needs to finish paying.
   *
   * `CONFIRM` carries the provider's client secret for this one payment. That
   * is scoped to this payment and is meant for the browser; it is not a
   * credential of this server's, and no key, webhook secret or account
   * identifier is ever placed here.
   */
  clientAction:
    | { kind: "NONE" }
    | { kind: "REDIRECT"; url: string }
    | { kind: "CONFIRM"; clientSecret: string };
};

export type PaymentStatusResult = {
  status: "PENDING" | "PAID" | "FAILED";
  /** What the provider says the buyer was actually charged. */
  settled: Money | null;
};

export type RefundRequest = {
  providerReference: string;
  money: Money;
  reason: string | null;
};

export type RefundResult = {
  providerReference: string;
  status: "PENDING" | "REFUNDED" | "FAILED";
};

/**
 * The result of checking a webhook's signature.
 *
 * Verification is part of the boundary, not of the module that consumes the
 * event: only the provider knows how its own signatures are computed, and an
 * unverified webhook is an instruction from a stranger.
 */
export type WebhookVerification =
  | { verified: true; eventId: string; eventType: string; payload: unknown }
  | { verified: false; reason: string };

/**
 * The collection boundary: taking money from a buyer.
 *
 * Deliberately separate from `PayoutProvider`. The two are not two halves of
 * one provider, because reach differs in each direction — a provider that can
 * charge a buyer in a country may have no way to pay a seller there. Keeping
 * them apart lets a market be served by one for collection and another for
 * disbursement without either pretending to cover both.
 *
 * Implementations must never log a card number, a provider secret or a
 * webhook signing key.
 */
export interface PaymentProvider {
  readonly name: string;

  /** False when the server has no credentials for this provider. */
  readonly configured: boolean;

  readonly capabilities: PaymentCapabilities;

  createIntent(request: PaymentIntentRequest): Promise<PaymentIntentResult>;

  /**
   * Asks the provider what really happened.
   *
   * The only authority on whether an order was paid. A client claim that a
   * payment succeeded is a claim, not a fact.
   */
  verifyStatus(providerReference: string): Promise<PaymentStatusResult>;

  refund(request: RefundRequest): Promise<RefundResult>;

  verifyWebhook(
    rawBody: Buffer,
    headers: Readonly<Record<string, string | undefined>>,
  ): WebhookVerification;
}

/** Raised when the provider rejects this server's credentials. */
export class PaymentAuthError extends Error {}

/** Raised for any other provider failure, including network and rate limits. */
export class PaymentProviderError extends Error {}
