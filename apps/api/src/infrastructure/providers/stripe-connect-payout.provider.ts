import {
  PayoutProviderError,
  type PayoutCapabilities,
  type PayoutProvider,
  type PayoutResult,
  type RecipientResult,
} from "./payout-provider.interface";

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
 * `docs.stripe.com/global-payouts/recipient-requirements`. Every one of these
 * is flagged `requiresAccessRequest` while the platform sits in the EEA:
 * Global Payouts sending is generally available from GB and US only.
 */
const GLOBAL_PAYOUTS_DESTINATIONS = [
  {
    country: "IN",
    currency: "INR",
    rail: "LOCAL_BANK" as const,
    requiredRecipientFields: ["email", "companyName"],
    requiresAccessRequest: true,
  },
  {
    country: "BD",
    currency: "BDT",
    rail: "LOCAL_BANK" as const,
    requiredRecipientFields: ["email", "companyName", "address", "taxId"],
    requiresAccessRequest: true,
  },
  {
    // PKR has no local bank method — wire only.
    country: "PK",
    currency: "PKR",
    rail: "WIRE" as const,
    requiredRecipientFields: ["email", "id", "companyName", "address"],
    requiresAccessRequest: true,
  },
];

/**
 * Stripe's disbursement reach, declared but not yet usable.
 *
 * This stands in until the platform holds Stripe credentials. It reports
 * `configured: false` and fails every call with the reason, in the same spirit
 * as `UnconfiguredInstagramProvider`: there is deliberately no implementation
 * that reports a successful payout, because a seller acting on a fake payout
 * is a seller chasing money that was never sent.
 *
 * Its capabilities are real even though its calls are not. That is the point —
 * the router can answer "can we pay a seller in Karachi?" honestly today,
 * before anyone writes a line of Stripe API code.
 */
export class StripeConnectPayoutProvider implements PayoutProvider {
  readonly name = "stripe-connect";
  readonly configured = false;

  constructor(private readonly platformCountry: string) {}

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
      destinations: [...crossBorder, ...GLOBAL_PAYOUTS_DESTINATIONS],
    };
  }

  private unavailable(): never {
    throw new PayoutProviderError(
      "Stripe Connect has no credentials configured on this server",
    );
  }

  async createRecipient(): Promise<RecipientResult> {
    this.unavailable();
  }

  async verifyRecipient(): Promise<RecipientResult> {
    this.unavailable();
  }

  async sendPayout(): Promise<PayoutResult> {
    this.unavailable();
  }

  async verifyPayoutStatus(): Promise<PayoutResult> {
    this.unavailable();
  }
}
