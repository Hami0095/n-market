import type { PaymentMethod } from "@marketplace/types";

/**
 * How a buyer can pay.
 *
 * Cash on delivery only. Online card payment is listed but disabled: no
 * payment provider is approved to collect in Pakistan and settle to Pakistani
 * sellers yet, and an option that cannot take money is worse than an option
 * that says so. It is kept visible, rather than hidden, because buyers ask
 * for it and the honest answer is "not yet".
 */
export const onlinePaymentAvailable = false;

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
    description: "Card payment isn't available yet. Choose cash on delivery.",
    enabled: onlinePaymentAvailable,
  },
];
