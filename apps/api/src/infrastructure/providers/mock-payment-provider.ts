import {
  type PaymentCapabilities,
  type PaymentIntentRequest,
  type PaymentIntentResult,
  type PaymentProvider,
  type PaymentStatusResult,
  type RefundRequest,
  type RefundResult,
  type WebhookVerification,
} from "./payment-provider.interface";

/**
 * A collection provider for local simulation only.
 *
 * It never reports a payment as PAID. A developer running the stack without
 * credentials gets an order that stays PENDING, which is the truth: no money
 * moved. Returning PAID here would let a storefront confirm and dispatch an
 * order against a payment that does not exist, and that mistake reaches
 * production the moment the mock is wired in by accident.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";
  readonly configured = true;

  readonly capabilities: PaymentCapabilities = {
    countries: ["PK", "IN", "BD", "IE", "DE", "GB"],
    currencies: ["PKR", "INR", "BDT", "EUR", "GBP"],
    methods: ["CARD", "WALLET", "BANK_TRANSFER", "COD"],
    localAcquiring: false,
  };

  async createIntent(
    request: PaymentIntentRequest,
  ): Promise<PaymentIntentResult> {
    if (!request.orderId || !request.money.amount)
      throw new Error("Mock payment requires an order and amount");
    return {
      providerReference: `mock-${request.orderId}`,
      status: "PENDING",
      clientAction: { kind: "NONE" },
    };
  }

  async verifyStatus(providerReference: string): Promise<PaymentStatusResult> {
    if (!providerReference.startsWith("mock-"))
      throw new Error("Unknown mock provider reference");
    // Never PAID. See the class comment.
    return { status: "PENDING", settled: null };
  }

  async refund(request: RefundRequest): Promise<RefundResult> {
    if (!request.providerReference.startsWith("mock-"))
      throw new Error("Unknown mock provider reference");
    return { providerReference: request.providerReference, status: "PENDING" };
  }

  verifyWebhook(): WebhookVerification {
    // The mock signs nothing, so nothing it receives can be trusted.
    return { verified: false, reason: "Mock provider does not sign webhooks" };
  }
}
