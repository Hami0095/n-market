import type {
  CountryCode,
  CurrencyCode,
  Money,
} from "./payment-provider.interface";

export const PAYOUT_PROVIDER = "PAYOUT_PROVIDER";

/**
 * How money reaches a seller.
 *
 * `LOCAL_BANK` is a domestic transfer in the seller's own country; `WIRE` is
 * an international transfer, which is slower, costs more and in several
 * markets is the only option available at all.
 */
export type PayoutRail = "LOCAL_BANK" | "WIRE";

/**
 * One country a provider can pay into, and the terms of doing so.
 *
 * A country is not simply supported or unsupported: the same provider may
 * reach a seller in one currency over one rail and nothing else. Pakistan, for
 * instance, is reachable in PKR by wire only, with no local bank method.
 */
export type PayoutDestination = {
  readonly country: CountryCode;
  readonly currency: CurrencyCode;
  readonly rail: PayoutRail;
  /**
   * Fields this destination requires before a payout will be accepted, beyond
   * bank details. Collected during seller onboarding, so onboarding has to be
   * able to ask what is needed rather than guess.
   */
  readonly requiredRecipientFields: readonly string[];
  /**
   * True when the capability is not generally available and needs an
   * approved request before it can be used in production.
   */
  readonly requiresAccessRequest: boolean;
};

export type PayoutCapabilities = {
  /** The country whose licence the platform pays out under. */
  readonly platformCountry: CountryCode;
  readonly destinations: readonly PayoutDestination[];
};

export type RecipientDetails = {
  sellerId: string;
  country: CountryCode;
  /**
   * The fields a destination asked for, as collected from the seller.
   *
   * Opaque to this boundary on purpose: what Bangladesh requires is not what
   * Ireland requires, and encoding either here would date instantly.
   */
  fields: Readonly<Record<string, string>>;
};

export type RecipientResult = {
  /** The provider's handle for this seller, persisted against the seller. */
  providerRecipientId: string;
  /**
   * PENDING when the provider still has verification outstanding. A seller is
   * never told they can be paid while this is PENDING.
   */
  status: "PENDING" | "READY" | "REJECTED";
  /** What is still missing, when the provider says anything is. */
  missingFields: readonly string[];
};

export type PayoutRequest = {
  /** The settlement this payout discharges, for reconciliation. */
  settlementId: string;
  providerRecipientId: string;
  money: Money;
};

export type PayoutResult = {
  providerReference: string;
  status: "PENDING" | "PAID" | "FAILED";
};

/**
 * The disbursement boundary: getting money to a seller.
 *
 * Separate from `PaymentProvider` because reach is asymmetric. This platform
 * collects in markets it cannot pay into, so the two sides are configured per
 * market independently. Collapsing them into one interface would make a
 * provider claim a market it only half serves, and the half it cannot serve is
 * the one a seller finds out about after the sale.
 *
 * A provider that cannot reach a country declares so through `capabilities`;
 * it does not fail at payout time.
 */
export interface PayoutProvider {
  readonly name: string;

  /** False when the server has no credentials for this provider. */
  readonly configured: boolean;

  readonly capabilities: PayoutCapabilities;

  /** Registers a seller so they can be paid; may leave verification open. */
  createRecipient(details: RecipientDetails): Promise<RecipientResult>;

  /** Re-reads a recipient's state, as the provider reports it now. */
  verifyRecipient(providerRecipientId: string): Promise<RecipientResult>;

  sendPayout(request: PayoutRequest): Promise<PayoutResult>;

  /** The only authority on whether a seller was actually paid. */
  verifyPayoutStatus(providerReference: string): Promise<PayoutResult>;
}

/** Raised when the provider rejects this server's credentials. */
export class PayoutAuthError extends Error {}

/** Raised for any other provider failure, including network and rate limits. */
export class PayoutProviderError extends Error {}
