import Stripe from "stripe";
import {
  PayoutAuthError,
  PayoutProviderError,
  type PayoutCapabilities,
  type PayoutProvider,
  type PayoutRequest,
  type PayoutResult,
  type RecipientDetails,
  type RecipientResult,
} from "./payout-provider.interface";
import { toMinorUnits } from "./stripe-money";

/**
 * Countries a Connect platform in the EEA can pay connected accounts in.
 *
 * Taken from Stripe's cross-border payouts availability: platform and
 * connected account must BOTH sit in this set. Verified 2026-12-22 against
 * `docs.stripe.com/connect/connect-cross-border-payouts`.
 *
 * India, Pakistan and Bangladesh are deliberately absent, because they are
 * absent from Stripe's list. They are reachable only through Global Payouts,
 * which is generally available to senders in GB and US only and is in private
 * preview for EEA senders — so for an EEA platform they are modelled below as
 * destinations requiring an access request, and the router will not select
 * them until that request is granted.
 */
const CROSS_BORDER_COUNTRIES = [
  "AT",
  "AU",
  "BE",
  "BG",
  "CA",
  "CH",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GB",
  "GR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LI",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "NO",
  "PL",
  "PT",
  "RO",
  "SE",
  "SG",
  "SI",
  "SK",
  "US",
] as const;

const EEA_CURRENCY: Readonly<Record<string, string>> = {
  GB: "GBP",
  US: "USD",
  CA: "CAD",
  AU: "AUD",
  CH: "CHF",
  SG: "SGD",
  DK: "DKK",
  NO: "NOK",
  SE: "SEK",
  PL: "PLN",
  CZ: "CZK",
  HU: "HUF",
  RO: "RON",
  BG: "BGN",
};

/**
 * Global Payouts destinations for this platform's South Asian markets.
 *
 * Verified 2026-12-22 against
 * `docs.stripe.com/global-payouts/recipient-requirements`. Whether these need
 * an access request depends on where the platform sits, so it is decided per
 * platform rather than baked in here.
 */
/**
 * Where Global Payouts can send from without requesting access.
 *
 * Generally available in GB and US; every other country, the EEA included, is
 * private preview and has to be approved before it can be used.
 */
const GLOBAL_PAYOUTS_SENDERS = ["GB", "US"] as const;

const GLOBAL_PAYOUTS_DESTINATIONS = [
  {
    country: "IN",
    currency: "INR",
    rail: "LOCAL_BANK" as const,
    requiredRecipientFields: ["email", "companyName"],
  },
  {
    country: "BD",
    currency: "BDT",
    rail: "LOCAL_BANK" as const,
    requiredRecipientFields: ["email", "companyName", "address", "taxId"],
  },
  {
    // PKR has no local bank method — wire only.
    country: "PK",
    currency: "PKR",
    rail: "WIRE" as const,
    requiredRecipientFields: ["email", "id", "companyName", "address"],
  },
];

/**
 * Stripe's disbursement side: moving a seller's share out of the platform
 * balance, for the separate charges and transfers flow.
 *
 * A "recipient" here is a Connect account. It is created with no capabilities
 * beyond receiving transfers, and it is reported READY only once Stripe says
 * `payouts_enabled` — never on creation. A seller told they can be paid while
 * verification is open is a seller the platform will fail to pay.
 *
 * Its capabilities stay honest whether or not credentials exist, so the router
 * can answer "can we pay a seller in Karachi?" before any money is at stake.
 * Today, for an EEA platform, that answer is still no.
 */
export class StripeConnectPayoutProvider implements PayoutProvider {
  readonly name = "stripe-connect";

  private readonly client: Stripe | null;

  constructor(private readonly platformCountry: string) {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    this.client = key
      ? new Stripe(key, {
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

  get capabilities(): PayoutCapabilities {
    // Both ends must sit in the cross-border set. If this platform does not,
    // it reaches none of these countries this way.
    const platformIsEligible = (
      CROSS_BORDER_COUNTRIES as readonly string[]
    ).includes(this.platformCountry);

    const crossBorder = platformIsEligible
      ? CROSS_BORDER_COUNTRIES.map((country) => ({
          country,
          currency: EEA_CURRENCY[country] ?? "EUR",
          rail: "LOCAL_BANK" as const,
          requiredRecipientFields: ["email", "companyName"],
          requiresAccessRequest: false,
        }))
      : [];

    return {
      platformCountry: this.platformCountry,
      destinations: [
        ...crossBorder,
        ...GLOBAL_PAYOUTS_DESTINATIONS.map((destination) => ({
          ...destination,
          requiresAccessRequest: !(
            GLOBAL_PAYOUTS_SENDERS as readonly string[]
          ).includes(this.platformCountry),
        })),
      ],
    };
  }

  private get stripe(): Stripe {
    if (!this.client)
      throw new PayoutProviderError(
        "Stripe Connect has no secret key configured on this server",
      );
    return this.client;
  }

  async createRecipient(details: RecipientDetails): Promise<RecipientResult> {
    const destination = this.capabilities.destinations.find(
      (candidate) => candidate.country === details.country,
    );
    if (!destination || destination.requiresAccessRequest)
      throw new PayoutProviderError(
        `Stripe cannot pay a seller in ${details.country} from ${this.platformCountry}`,
      );

    try {
      const account = await this.stripe.accounts.create(
        {
          country: details.country,
          email: details.fields.email,
          // Transfers only. This platform is merchant of record, so the
          // connected account never charges a buyer itself.
          capabilities: { transfers: { requested: true } },
          controller: {
            // The platform owns pricing, losses and the seller-facing UI,
            // which is what separate charges and transfers requires.
            fees: { payer: "application" },
            losses: { payments: "application" },
            stripe_dashboard: { type: "none" },
          },
          metadata: { sellerId: details.sellerId },
        },
        { idempotencyKey: `seller-${details.sellerId}` },
      );

      return this.describe(account);
    } catch (error) {
      throw this.translate(error);
    }
  }

  async verifyRecipient(providerRecipientId: string): Promise<RecipientResult> {
    try {
      return this.describe(
        await this.stripe.accounts.retrieve(providerRecipientId),
      );
    } catch (error) {
      throw this.translate(error);
    }
  }

  /**
   * What Stripe says about a connected account right now.
   *
   * READY requires `payouts_enabled`. `currently_due` being empty is not
   * enough: Stripe can accept every field and still withhold payouts while it
   * verifies them.
   */
  private describe(account: Stripe.Account): RecipientResult {
    const requirements = account.requirements;
    const missing = [
      ...(requirements?.currently_due ?? []),
      ...(requirements?.past_due ?? []),
    ];

    if (requirements?.disabled_reason && missing.length === 0)
      return {
        providerRecipientId: account.id,
        status: "REJECTED",
        missingFields: [],
      };

    return {
      providerRecipientId: account.id,
      status: account.payouts_enabled ? "READY" : "PENDING",
      missingFields: missing,
    };
  }

  async sendPayout(request: PayoutRequest): Promise<PayoutResult> {
    try {
      const transfer = await this.stripe.transfers.create(
        {
          amount: toMinorUnits(request.money.amount, request.money.currency),
          currency: request.money.currency.toLowerCase(),
          destination: request.providerRecipientId,
          metadata: { settlementId: request.settlementId },
        },
        // A retried settlement must not pay a seller twice.
        { idempotencyKey: `settlement-${request.settlementId}` },
      );

      // A created transfer is accepted, not yet arrived.
      return { providerReference: transfer.id, status: "PENDING" };
    } catch (error) {
      throw this.translate(error);
    }
  }

  async verifyPayoutStatus(providerReference: string): Promise<PayoutResult> {
    try {
      const transfer = await this.stripe.transfers.retrieve(providerReference);

      // A reversed transfer did not pay the seller, whatever it once did.
      if (transfer.reversed) return { providerReference, status: "FAILED" };

      return {
        providerReference,
        status: transfer.destination_payment ? "PAID" : "PENDING",
      };
    } catch (error) {
      throw this.translate(error);
    }
  }

  private translate(error: unknown): Error {
    if (error instanceof Stripe.errors.StripeAuthenticationError)
      return new PayoutAuthError("Stripe rejected this server's secret key");
    if (error instanceof Stripe.errors.StripeError)
      return new PayoutProviderError(error.message);
    if (error instanceof Error) return new PayoutProviderError(error.message);
    return new PayoutProviderError("Unknown Stripe failure");
  }
}
