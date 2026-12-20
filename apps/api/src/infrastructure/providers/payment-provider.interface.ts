export interface PaymentProvider {
  readonly name: string;
  createIntent(
    orderId: string,
    amount: string,
  ): Promise<{ id: string; status: "PENDING" }>;
  verifyStatus(
    providerReference: string,
  ): Promise<{ status: "PENDING" | "PAID" | "FAILED" }>;
}
