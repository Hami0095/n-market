import type {
  PayoutCapabilities,
  PayoutProvider,
  PayoutRequest,
  PayoutResult,
  RecipientDetails,
  RecipientResult,
} from "./payout-provider.interface";

/**
 * A disbursement provider for local simulation only.
 *
 * It never reports a payout as PAID and never reports a recipient as READY.
 * A seller who appears payable without a real provider behind them is a seller
 * the platform will fail to pay, and a settlement marked discharged against a
 * payout that never happened has to be unpicked from the ledger by hand.
 */
export class MockPayoutProvider implements PayoutProvider {
  readonly name = "mock";
  readonly configured = true;

  readonly capabilities: PayoutCapabilities = {
    platformCountry: "IE",
    destinations: [
      {
        country: "IE",
        currency: "EUR",
        rail: "LOCAL_BANK",
        requiredRecipientFields: ["email", "companyName"],
        requiresAccessRequest: false,
      },
    ],
  };

  async createRecipient(details: RecipientDetails): Promise<RecipientResult> {
    if (!details.sellerId) throw new Error("Mock payout requires a seller");
    return {
      providerRecipientId: `mock-recipient-${details.sellerId}`,
      status: "PENDING",
      missingFields: [],
    };
  }

  async verifyRecipient(providerRecipientId: string): Promise<RecipientResult> {
    if (!providerRecipientId.startsWith("mock-recipient-"))
      throw new Error("Unknown mock recipient");
    // Never READY. See the class comment.
    return { providerRecipientId, status: "PENDING", missingFields: [] };
  }

  async sendPayout(request: PayoutRequest): Promise<PayoutResult> {
    if (!request.settlementId)
      throw new Error("Mock payout requires a settlement");
    return {
      providerReference: `mock-payout-${request.settlementId}`,
      status: "PENDING",
    };
  }

  async verifyPayoutStatus(providerReference: string): Promise<PayoutResult> {
    if (!providerReference.startsWith("mock-payout-"))
      throw new Error("Unknown mock payout reference");
    // Never PAID. See the class comment.
    return { providerReference, status: "PENDING" };
  }
}
