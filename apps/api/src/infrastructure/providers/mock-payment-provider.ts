import type { PaymentProvider } from "./payment-provider.interface";

export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";

  async createIntent(orderId: string, amount: string) {
    if (!orderId || !amount)
      throw new Error("Mock payment requires an order and amount");
    return { id: `mock-${orderId}`, status: "PENDING" as const };
  }

  async verifyStatus(providerReference: string) {
    if (!providerReference.startsWith("mock-"))
      throw new Error("Unknown mock provider reference");
    return { status: "PENDING" as const };
  }
}
