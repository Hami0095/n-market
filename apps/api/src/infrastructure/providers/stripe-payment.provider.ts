import Stripe from "stripe";
import {
  PaymentAuthError,
  PaymentProviderError,
  type PaymentCapabilities,
  type PaymentIntentRequest,
  type PaymentIntentResult,
  type PaymentProvider,
  type PaymentStatusResult,
  type RefundRequest,
  type RefundResult,
  type WebhookVerification,
} from "./payment-provider.interface";
import { fromMinorUnits, toMinorUnits } from "./stripe-money";

/**
 * Stripe's collection side, using separate charges and transfers.
 *
 * The charge is created on the platform account with no `transfer_data`. That
 * is forced by the product: a cart spans several stores, and neither direct
 * nor destination charges can split one payment across them. It also lets the
 * platform hold funds until a seller order is fulfilled, which destination
 * charges cannot do — they transfer on payment success.
 *
 * Transfers to sellers are therefore a separate step, owned by settlements,
 * not by this class. What happens here stops at "the buyer paid".
 *
 * This provider is the merchant of record. The platform's name appears on the
 * buyer's statement, and disputes are debited from the platform's balance.
 */
/**
 * Converts the platform's fee to minor units, refusing an impossible one.
 *
 * Stripe rejects a fee above the charge, but it would also accept a fee equal
 * to it, which would transfer a seller nothing. Both are caught here rather
 * than at Stripe, so the failure names the arithmetic that produced it.
 */
function applicationFee(fee: string, currency: string, charge: number): number {
  const minor = toMinorUnits(fee, currency);
  if (minor < 0)
    throw new PaymentProviderError(`Platform fee cannot be negative: ${fee}`);
  if (minor > charge)
    throw new PaymentProviderError(
      `Platform fee ${minor} exceeds the ${charge} being charged`,
    );
  return minor;
}

export class StripePaymentProvider implements PaymentProvider {
  readonly name = "stripe";

  private readonly client: Stripe | null;

  constructor() {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    this.client = key
      ? new Stripe(key, {
          // Pinned deliberately: an account's default API version can change
          // under us and silently alter response shapes.
          apiVersion: "2026-12-16.endive",
          typescript: true,
          telemetry: false,
          maxNetworkRetries: 2,
        })
      : null;
  }

  get configured(): boolean {
    return this.client !== null && this.webhookSecret.length > 0;
  }

  private get webhookSecret(): string {
    return process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  }

  /**
   * What this account can collect, read from configuration.
   *
   * Presentment currencies and enabled payment methods are per-account
   * Dashboard settings that this code cannot discover, so they are declared
   * rather than guessed. `localAcquiring` is false because an EEA platform
   * charging a South Asian buyer is doing cross-border acceptance: it works,
   * it authorises worse, and it carries FX.
   */
  get capabilities(): PaymentCapabilities {
    return {
      countries: list("STRIPE_BUYER_COUNTRIES", ["IE", "DE", "GB"]),
      currencies: list("STRIPE_PRESENTMENT_CURRENCIES", ["EUR"]),
      methods: ["CARD"],
      localAcquiring: false,
    };
  }

  private get stripe(): Stripe {
    if (!this.client)
      throw new PaymentProviderError(
        "Stripe has no secret key configured on this server",
      );
    return this.client;
  }

  async createIntent(
    request: PaymentIntentRequest,
  ): Promise<PaymentIntentResult> {
    const { money, orderId, destination } = request;
    const amount = toMinorUnits(money.amount, money.currency);
    try {
      const intent = await this.stripe.paymentIntents.create(
        {
          amount,
          currency: money.currency.toLowerCase(),
          // A destination charge: the platform is the merchant of record and
          // Stripe moves the balance to the seller on success. Exactly one
          // destination, which is why an order with several sellers is
          // several charges rather than one with several destinations.
          //
          // `on_behalf_of` is deliberately not set. It would make the
          // connected account the merchant of record for settlement and
          // pricing, which is the opposite of the arrangement here.
          ...(destination
            ? {
                transfer_data: { destination: destination.accountId },
                application_fee_amount: applicationFee(
                  destination.applicationFee,
                  money.currency,
                  amount,
                ),
              }
            : {}),
          automatic_payment_methods: { enabled: true },
          metadata: { orderId, attempt: request.attemptKey },
        },
        // Replaying a checkout must not charge a buyer twice. Keyed by the
        // attempt, not the order, because one order can be several charges.
        { idempotencyKey: `attempt-${request.attemptKey}` },
      );

      if (!intent.client_secret)
        throw new PaymentProviderError(
          "Stripe returned a payment intent with no client secret",
        );

      return {
        providerReference: intent.id,
        status: "PENDING",
        clientAction: { kind: "CONFIRM", clientSecret: intent.client_secret },
      };
    } catch (error) {
      throw this.translate(error);
    }
  }

  /**
   * Asks Stripe what really happened.
   *
   * `succeeded` is the only status that means paid. `requires_capture` is not:
   * the money is authorised but uncollected, and treating it as paid would
   * dispatch an order against funds the platform has not taken.
   */
  async verifyStatus(providerReference: string): Promise<PaymentStatusResult> {
    try {
      const intent =
        await this.stripe.paymentIntents.retrieve(providerReference);

      if (intent.status === "succeeded")
        return {
          status: "PAID",
          settled: {
            amount: fromMinorUnits(
              intent.amount_received,
              intent.currency.toUpperCase(),
            ),
            currency: intent.currency.toUpperCase(),
          },
        };

      if (intent.status === "canceled")
        return { status: "FAILED", settled: null };

      return { status: "PENDING", settled: null };
    } catch (error) {
      throw this.translate(error);
    }
  }

  async refund(request: RefundRequest): Promise<RefundResult> {
    try {
      const refund = await this.stripe.refunds.create(
        {
          payment_intent: request.providerReference,
          amount: toMinorUnits(request.money.amount, request.money.currency),
          ...(request.reason ? { metadata: { reason: request.reason } } : {}),
        },
        { idempotencyKey: `refund-${request.providerReference}` },
      );

      return {
        providerReference: refund.id,
        status: refund.status === "succeeded" ? "REFUNDED" : "PENDING",
      };
    } catch (error) {
      throw this.translate(error);
    }
  }

  /**
   * Checks a webhook really came from Stripe.
   *
   * Verification needs the exact bytes Stripe signed, so the caller must hand
   * over the raw body — a parsed and re-serialised object will not verify.
   * An unverified webhook is an instruction from a stranger, so this returns
   * a reason rather than throwing, and the caller drops the request.
   */
  verifyWebhook(
    rawBody: Buffer,
    headers: Readonly<Record<string, string | undefined>>,
  ): WebhookVerification {
    const signature = headers["stripe-signature"];
    if (!signature) return { verified: false, reason: "No signature header" };
    if (!this.webhookSecret)
      return { verified: false, reason: "No webhook secret configured" };

    try {
      const event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.webhookSecret,
      );
      return {
        verified: true,
        eventId: event.id,
        eventType: event.type,
        payload: event.data.object,
      };
    } catch (error) {
      // Never echo the signature or the secret back to the caller.
      return {
        verified: false,
        reason:
          error instanceof Error ? error.message : "Signature check failed",
      };
    }
  }

  /** Keeps Stripe's error taxonomy out of the modules that call this. */
  private translate(error: unknown): Error {
    if (error instanceof Stripe.errors.StripeAuthenticationError)
      return new PaymentAuthError("Stripe rejected this server's secret key");
    if (error instanceof Stripe.errors.StripeError)
      return new PaymentProviderError(error.message);
    if (error instanceof Error) return new PaymentProviderError(error.message);
    return new PaymentProviderError("Unknown Stripe failure");
  }
}

/** Reads a comma-separated env list, falling back to a default. */
function list(name: string, fallback: readonly string[]): readonly string[] {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  return raw
    .split(",")
    .map((entry) => entry.trim().toUpperCase())
    .filter(Boolean);
}
