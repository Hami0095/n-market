import type { CountryCode } from "./payment-provider.interface";

export const CONNECT_ACCOUNT_PROVIDER = "CONNECT_ACCOUNT_PROVIDER";

/**
 * A seller's account as the provider reports it now.
 *
 * `transfersActive` is the only field checkout may gate on. It mirrors one
 * capability — whether the provider will move money to this account — and
 * deliberately does not expose whether the account can take its own charges,
 * which is a different question and not this platform's concern: under
 * destination charges the platform is the merchant of record.
 */
export type ConnectAccountState = {
  accountId: string;
  /** True only when the provider will accept a transfer to this account. */
  transfersActive: boolean;
  /**
   * What the provider still wants from the seller, verbatim.
   *
   * Opaque on purpose: requirement names differ by country and change without
   * notice, so re-encoding them here would date immediately. Onboarding shows
   * them; nothing branches on them.
   */
  requirementsDue: unknown;
};

export type CreateConnectAccountRequest = {
  /** Used to build the idempotency key, so a retry cannot create a second account. */
  storeId: string;
  /** Where the seller is. Decides whether the provider can reach them at all. */
  country: CountryCode;
  /**
   * The seller's contact address. Required, not optional: a recipient
   * configuration is refused without one, so a store with no contact email
   * has to be asked for one before it can be registered at all.
   */
  contactEmail: string;
  /** Shown to the seller in the provider's own onboarding UI. */
  displayName: string;
};

/**
 * A short-lived secret the browser uses to render the provider's own
 * onboarding UI.
 *
 * Only the client secret crosses to the frontend. The account id stays on the
 * server: it is a durable identifier for someone's earnings, and the browser
 * has no use for it that the client secret does not already serve.
 */
export type ConnectOnboardingSession = {
  clientSecret: string;
  expiresAt: Date;
};

/**
 * Registering a seller so the platform can pay them.
 *
 * Separate from both `PaymentProvider` and `PayoutProvider`. Collection is
 * about a buyer's money; payout here is not a transfer this server initiates
 * at all — with destination charges the provider moves funds to the seller on
 * payment success. What is left is account lifecycle: create, onboard, and
 * answer whether the account may yet be paid. That is this boundary.
 *
 * Implementations must never log an account id alongside a secret, and must
 * never accept an account id supplied by a client.
 */
export interface ConnectAccountProvider {
  readonly name: string;

  /** False when the server has no credentials for this provider. */
  readonly configured: boolean;

  /** Seller countries this provider can register an account for. */
  readonly supportedCountries: readonly CountryCode[];

  createAccount(
    request: CreateConnectAccountRequest,
  ): Promise<ConnectAccountState>;

  /** Re-reads the account's state, as the provider reports it now. */
  getAccountState(accountId: string): Promise<ConnectAccountState>;

  createOnboardingSession(accountId: string): Promise<ConnectOnboardingSession>;
}

/** Raised when the provider rejects this server's credentials. */
export class ConnectAuthError extends Error {}

/** Raised when the provider cannot register a seller in that country. */
export class ConnectCountryNotSupportedError extends Error {}

/** Raised for any other provider failure, including network and rate limits. */
export class ConnectProviderError extends Error {}
