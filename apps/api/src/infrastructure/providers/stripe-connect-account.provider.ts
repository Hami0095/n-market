import Stripe from "stripe";
import {
  ConnectAuthError,
  ConnectCountryNotSupportedError,
  ConnectProviderError,
  type ConnectAccountProvider,
  type ConnectAccountState,
  type ConnectOnboardingSession,
  type CreateConnectAccountRequest,
} from "./connect-account.interface";
import type { CountryCode } from "./payment-provider.interface";

/**
 * The capability that decides whether this platform may pay a seller.
 *
 * Read as a path rather than inferred from `charges_enabled` or from the
 * presence of a `return_url`: an account can be able to take its own charges
 * and still refuse a transfer from this platform, and the two failures look
 * identical from the outside until a sale has already happened.
 */
const TRANSFERS_CAPABILITY = "stripe_balance.stripe_transfers" as const;

/**
 * Seller countries Connect can reach from this platform.
 *
 * Declared, not discovered: Stripe exposes no endpoint that answers "can I
 * create a connected account in country X from this platform", and guessing
 * means a seller finds out at payout time. Pakistan is deliberately absent —
 * it is outside Connect's cross-border set, and no configuration of this
 * provider can reach it.
 */
function supportedCountries(): readonly CountryCode[] {
  const configured = process.env.STRIPE_CONNECT_SELLER_COUNTRIES?.trim();
  if (!configured) return ["SE"];
  return configured
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter((code) => code.length === 2);
}

/**
 * Stripe's account lifecycle, on the Accounts v2 API.
 *
 * Accounts are created with the recipient configuration only. This platform is
 * the merchant of record for every sale, so a seller needs to receive funds
 * and nothing else: no `merchant` configuration, and therefore no ability to
 * charge buyers independently or to appear on a buyer's statement.
 *
 * `fees_collector` and `losses_collector` are both the platform. That is not
 * adjustable after creation, and it is the reason this platform must run its
 * own dispute and refund recovery: an Express seller cannot see either.
 */
export class StripeConnectAccountProvider implements ConnectAccountProvider {
  readonly name = "stripe";

  private readonly client: Stripe | null;

  constructor() {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    this.client = key
      ? new Stripe(key, {
          // Pinned to the same version as the collection provider. A v2
          // account's response shape is version-dependent, and the webhook
          // endpoint has to be created on this version to match.
          apiVersion: "2026-12-16.endive",
          typescript: true,
          telemetry: false,
          maxNetworkRetries: 2,
        })
      : null;
  }

  get configured(): boolean {
    return this.client !== null;
  }

  get supportedCountries(): readonly CountryCode[] {
    return supportedCountries();
  }

  async createAccount(
    request: CreateConnectAccountRequest,
  ): Promise<ConnectAccountState> {
    const country = request.country.trim().toUpperCase();
    if (!this.supportedCountries.includes(country))
      throw new ConnectCountryNotSupportedError(
        `Stripe Connect cannot register a seller account in ${country}.`,
      );

    const account = await this.call(() =>
      this.stripe.v2.core.accounts.create(
        {
          contact_email: request.contactEmail,
          display_name: request.displayName,
          identity: { country },
          configuration: {
            recipient: {
              capabilities: {
                stripe_balance: { stripe_transfers: { requested: true } },
              },
            },
          },
          defaults: {
            responsibilities: {
              fees_collector: "application",
              losses_collector: "application",
            },
          },
          dashboard: "express",
          include: ["configuration.recipient", "requirements"],
        },
        {
          // Keyed to the store, so a retried request — a double-clicked
          // button, a replayed job — returns the account that already
          // exists rather than opening a second one for the same seller.
          idempotencyKey: `connect-account:${request.storeId}`,
        },
      ),
    );

    return readState(account);
  }

  async getAccountState(accountId: string): Promise<ConnectAccountState> {
    const account = await this.call(() =>
      this.stripe.v2.core.accounts.retrieve(accountId, {
        include: ["configuration.recipient", "requirements"],
      }),
    );
    return readState(account);
  }

  async createOnboardingSession(
    accountId: string,
  ): Promise<ConnectOnboardingSession> {
    const session = await this.call(() =>
      this.stripe.accountSessions.create({
        account: accountId,
        components: {
          account_onboarding: { enabled: true },
          notification_banner: { enabled: true },
        },
      }),
    );

    return {
      clientSecret: session.client_secret,
      expiresAt: new Date(session.expires_at * 1000),
    };
  }

  private get stripe(): Stripe {
    if (!this.client)
      throw new ConnectProviderError(
        "Stripe has no secret key configured on this server",
      );
    return this.client;
  }

  /**
   * Runs a Stripe call and translates its failures.
   *
   * Stripe's own error carries request ids and sometimes echoes parameters, so
   * only the message is kept and the original is dropped: an error that is
   * logged upstream should not be the thing that puts a key in a log file.
   */
  private async call<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof Stripe.errors.StripeAuthenticationError)
        throw new ConnectAuthError("Stripe rejected this server's API key.");
      if (error instanceof Stripe.errors.StripeError)
        throw new ConnectProviderError(error.message);
      throw new ConnectProviderError("Stripe could not be reached.");
    }
  }
}

/**
 * Reads readiness out of a v2 account.
 *
 * Absent or unrecognised capability data reads as not ready. A missing field
 * is not a reason to assume a seller can be paid; it is a reason to wait for
 * the webhook that says so.
 */
function readState(account: unknown): ConnectAccountState {
  const record = asRecord(account);
  const id = typeof record.id === "string" ? record.id : null;
  if (!id)
    throw new ConnectProviderError("Stripe returned an account with no id.");

  const recipient = asRecord(asRecord(record.configuration).recipient);
  const capabilities = asRecord(recipient.capabilities);
  const balance = asRecord(capabilities.stripe_balance);
  const transfers = asRecord(balance.stripe_transfers);

  return {
    accountId: id,
    transfersActive: transfers.status === "active",
    requirementsDue: record.requirements ?? null,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

export { TRANSFERS_CAPABILITY };
