import type { OrderDetail, PaymentMethod } from "@marketplace/types";
import { config } from "../config";
import { api } from "./client";

/**
 * Payment boundary.
 *
 * The frontend NEVER determines whether a payment succeeded. It starts a
 * payment, lets the provider collect the card, and then asks the server what
 * happened. A provider telling the browser "succeeded" is not proof: only the
 * server's answer is, and the server verifies it against the provider.
 */

/** What the browser must do to finish paying. */
export type ClientAction =
  | { kind: "NONE" }
  | { kind: "REDIRECT"; url: string }
  /**
   * Confirm in the browser with the provider's SDK. `clientSecret` is scoped
   * to this one payment and is meant to be public; it is not an API key.
   */
  | { kind: "CONFIRM"; clientSecret: string };

/**
 * One seller's charge on an order.
 *
 * An order spanning several sellers is several charges, because a destination
 * charge carries exactly one destination. Each is confirmed on its own.
 */
export type Charge = {
  paymentId: string;
  storeId: string | null;
  /** Shown to the buyer so they know whose part they are paying. */
  storeName: string | null;
  /** A decimal string; the server decided it, not this app. */
  amount: string;
  currency: string;
  /** The provider's reference for this attempt. */
  reference: string;
  status: "PENDING";
  clientAction: ClientAction;
};

export type PaymentIntent = {
  orderId: string;
  /** One per seller still owed money, in a stable order. */
  charges: Charge[];
};

/**
 * Starts payment for an order the server already created.
 *
 * Sends no amount. The server charges what the order says it costs, so a
 * tampered client cannot change the price.
 */
export function startPayment(orderId: string): Promise<PaymentIntent> {
  return api.request<PaymentIntent>(
    `/payments/orders/${encodeURIComponent(orderId)}/intent`,
    { method: "POST" },
  );
}

/**
 * Reads the order's payment status as the SERVER sees it.
 *
 * Used after the provider says it is done. The server only moves an order to
 * PAID once the provider's signed webhook confirms it, so this can legitimately
 * still read PENDING for a few seconds after a successful card confirmation.
 */
export async function readPaymentStatus(
  reference: string,
): Promise<OrderDetail["paymentStatus"]> {
  const order = await api.request<OrderDetail>(
    `/orders/${encodeURIComponent(reference)}`,
  );
  return order.paymentStatus;
}

/** True when this deployment can actually take a card. */
export const onlinePaymentAvailable = config.stripePublishableKey !== null;

/** Payment methods, for rendering the choice. */
export const paymentMethods: Array<{
  value: PaymentMethod;
  label: string;
  description: string;
  /** False when nothing behind this option can take money. */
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
    label: "Card",
    description:
      "Your card is handled by Stripe and never touches this site. Your order is sent to the seller once our server has confirmed the payment with Stripe.",
    enabled: onlinePaymentAvailable,
  },
];
