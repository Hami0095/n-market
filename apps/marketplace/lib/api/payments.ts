import type { OrderDetail, PaymentMethod } from "@marketplace/types";
import { api } from "./client";

/**
 * Payment boundary.
 *
 * The frontend NEVER determines whether a payment succeeded. It starts a
 * payment session, hands the customer to the provider, and then asks the
 * server what happened. Payment status is read only from the server, which
 * verifies it against the provider directly.
 *
 * No payment provider is connected yet. `startPayment` will fail until the
 * backend implements `POST /payments/session`.
 */

export type PaymentSession = {
  /** Server-generated identifier used to poll for the outcome. */
  sessionId: string;
  /**
   * Where to send the customer to authorise the payment. Null for Cash on
   * Delivery, which needs no redirect.
   */
  redirectUrl: string | null;
  provider: string;
  expiresAt: string;
};

export type PaymentOutcome = {
  /** Mirrors the order's payment status as the SERVER sees it. */
  status: OrderDetail["paymentStatus"];
  /** Set when the provider declined or the session expired. */
  failureReason: string | null;
};

/** Starts a payment for an order the server has already created. */
export function startPayment(input: {
  orderReference: string;
  method: PaymentMethod;
}): Promise<PaymentSession> {
  return api.request<PaymentSession>("/payments/session", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * Reads the verified outcome of a payment.
 *
 * Call this after the customer returns from the provider. A redirect back to
 * the app is not proof of payment — only this response is, and it reflects the
 * server's own verification with the provider.
 */
export function getPaymentOutcome(sessionId: string): Promise<PaymentOutcome> {
  return api.request<PaymentOutcome>(
    `/payments/session/${encodeURIComponent(sessionId)}`,
  );
}

/** Payment methods the platform intends to support, for rendering the choice. */
export const paymentMethods: Array<{
  value: PaymentMethod;
  label: string;
  description: string;
  /** False until the provider integration is live. */
  enabled: boolean;
}> = [
  {
    value: "COD",
    label: "Cash on delivery",
    description:
      "Pay the courier when your order arrives. Available nationwide on orders under PKR 20,000.",
    enabled: true,
  },
  {
    value: "ONLINE",
    label: "Card or wallet",
    description:
      "Debit card, credit card, JazzCash or Easypaisa. Payment is confirmed by our server before your order is sent to the seller.",
    enabled: false,
  },
];
