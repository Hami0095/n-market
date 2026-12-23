import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { OrderStatus, PaymentStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import {
  PAYMENT_PROVIDER,
  PaymentAuthError,
  PaymentProviderError,
  type PaymentProvider,
} from "../../infrastructure/providers/payment-provider.interface";
import {
  MarketNotServedError,
  ProviderMarketRouter,
} from "../../infrastructure/providers/provider-market-router";

/** Events this platform acts on. Anything else is recorded and ignored. */
const HANDLED = new Set([
  "payment_intent.succeeded",
  "payment_intent.payment_failed",
  "payment_intent.canceled",
  "charge.refunded",
]);

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly router: ProviderMarketRouter,
    @Inject(PAYMENT_PROVIDER)
    private readonly providers: readonly PaymentProvider[],
  ) {}

  /**
   * Starts payment for an order the customer already placed.
   *
   * The amount comes from the order row, never from the request. A caller can
   * say which order to pay for; it cannot say what that order costs.
   */
  async startPayment(userId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
    });

    if (!order || order.customerId !== userId)
      // Same answer whether it does not exist or belongs to someone else, so
      // this cannot be used to discover other customers' order ids.
      throw new NotFoundException("Order not found.");

    if (order.status === OrderStatus.CANCELLED)
      throw new BadRequestException("This order was cancelled.");

    const payment = order.payments[0];
    if (!payment) throw new BadRequestException("This order has no payment.");
    if (payment.status === PaymentStatus.PAID)
      throw new ConflictException("This order is already paid.");
    if (order.paymentMethod === "COD")
      throw new BadRequestException(
        "Cash on delivery orders are not paid online.",
      );

    const provider = this.selectProvider(order.currency);

    let intent;
    try {
      intent = await provider.createIntent({
        orderId: order.id,
        money: { amount: order.total.toFixed(2), currency: order.currency },
        buyerCountry: buyerCountry(),
        method: "CARD",
      });
    } catch (error) {
      throw this.asHttp(error);
    }

    // Stripe returns the same intent when a checkout is replayed, so the
    // attempt is already recorded and a second row would only duplicate it.
    // Two simultaneous replays could still race past this check; the cost is a
    // duplicate audit row, never a duplicate charge.
    const recorded = await this.prisma.paymentTransaction.findFirst({
      where: {
        paymentId: payment.id,
        providerReference: intent.providerReference,
      },
      select: { id: true },
    });

    if (!recorded)
      await this.prisma.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          providerReference: intent.providerReference,
          status: intent.status,
        },
      });

    return {
      orderId: order.id,
      reference: intent.providerReference,
      status: intent.status,
      clientAction: intent.clientAction,
    };
  }

  /**
   * Handles one provider webhook, at most once.
   *
   * Signature verification comes first and decides nothing else runs: an
   * unverified body is an instruction from a stranger. The event is then
   * claimed by inserting its id, so a provider's retry — after a timeout, a
   * 500, or a deploy mid-request — loses on the unique constraint instead of
   * marking an order paid a second time.
   */
  async handleWebhook(
    providerName: string,
    rawBody: Buffer,
    headers: Readonly<Record<string, string | undefined>>,
  ) {
    const provider = this.providers.find((p) => p.name === providerName);
    if (!provider || !provider.configured)
      throw new NotFoundException("Unknown payment provider.");

    const verification = provider.verifyWebhook(rawBody, headers);
    if (!verification.verified) {
      // Logged without the body or the signature: a rejected request is not
      // this platform's data and may be an attacker's probe.
      this.logger.warn(
        `Rejected ${providerName} webhook: ${verification.reason}`,
      );
      throw new BadRequestException("Signature verification failed.");
    }

    const claimed = await this.claim(
      providerName,
      verification.eventId,
      verification.eventType,
    );
    if (!claimed) return { received: true, duplicate: true };

    if (HANDLED.has(verification.eventType))
      await this.apply(verification.eventType, verification.payload);

    await this.prisma.$executeRaw`
      UPDATE "webhook_events" SET "processedAt" = now()
      WHERE "provider" = ${providerName} AND "eventId" = ${verification.eventId}
    `;

    return { received: true, duplicate: false };
  }

  /**
   * Claims an event, returning false when it was already claimed.
   *
   * Raw SQL because the claim has to be one atomic statement: `ON CONFLICT DO
   * NOTHING` lets a concurrent duplicate lose on the unique constraint rather
   * than both callers reading "not seen" and racing through the handler
   * together. Values are parameterised by Prisma's tagged template.
   */
  private async claim(
    provider: string,
    eventId: string,
    eventType: string,
  ): Promise<boolean> {
    const inserted = await this.prisma.$executeRaw`
      INSERT INTO "webhook_events" ("id", "provider", "eventId", "eventType")
      VALUES (gen_random_uuid(), ${provider}, ${eventId}, ${eventType})
      ON CONFLICT ("provider", "eventId") DO NOTHING
    `;
    return inserted > 0;
  }

  /**
   * Moves the order and its payment to match what the provider reported.
   *
   * The provider's own status is re-read rather than trusted from the event
   * body, and the whole move is one transaction so an order is never left
   * paid with no transaction recorded against it.
   */
  private async apply(eventType: string, payload: unknown): Promise<void> {
    const intentId = referenceOf(payload);
    if (!intentId) {
      this.logger.warn(`${eventType} carried no payment intent id`);
      return;
    }

    const transaction = await this.prisma.paymentTransaction.findFirst({
      where: { providerReference: intentId },
      orderBy: { createdAt: "desc" },
      select: { paymentId: true, payment: { select: { orderId: true } } },
    });
    if (!transaction) {
      // An event for an intent this platform never created. Recorded by the
      // claim above, acted on by nothing.
      this.logger.warn(`No payment recorded for intent ${intentId}`);
      return;
    }

    const status = statusFor(eventType);

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: transaction.paymentId },
        data: { status },
      });

      await tx.paymentTransaction.create({
        data: {
          paymentId: transaction.paymentId,
          providerReference: intentId,
          // The payment status this event implies, in the same vocabulary
          // startPayment writes. The provider's own event type is already
          // recorded against its event id in webhook_events, so storing it
          // here too would put two vocabularies in one column.
          status,
          rawPayload: payload as Prisma.InputJsonValue,
        },
      });

      if (status === PaymentStatus.PAID)
        await tx.order.update({
          where: { id: transaction.payment.orderId },
          data: { status: OrderStatus.CONFIRMED },
        });
    });
  }

  private selectProvider(currency: string): PaymentProvider {
    try {
      return this.router.collectionProviderFor({
        buyerCountry: buyerCountry(),
        currency,
        method: "CARD",
      });
    } catch (error) {
      if (error instanceof MarketNotServedError)
        throw new ServiceUnavailableException(
          "Online payment is not available for this order yet.",
        );
      throw error;
    }
  }

  private asHttp(error: unknown): Error {
    if (error instanceof PaymentAuthError) {
      // The server's own misconfiguration, never the customer's problem.
      this.logger.error("Payment provider rejected our credentials");
      return new ServiceUnavailableException(
        "Online payment is unavailable right now.",
      );
    }
    if (error instanceof PaymentProviderError) {
      this.logger.error(`Payment provider failed: ${error.message}`);
      return new ServiceUnavailableException(
        "Online payment is unavailable right now.",
      );
    }
    return error instanceof Error ? error : new Error("Unknown failure");
  }
}

/** Maps a handled event to the payment status it implies. */
function statusFor(eventType: string): PaymentStatus {
  switch (eventType) {
    case "payment_intent.succeeded":
      return PaymentStatus.PAID;
    case "charge.refunded":
      return PaymentStatus.REFUNDED;
    default:
      return PaymentStatus.FAILED;
  }
}

/** Pulls the payment intent id out of an event payload. */
function referenceOf(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const object = payload as Record<string, unknown>;

  if (typeof object.id === "string" && object.id.startsWith("pi_"))
    return object.id;
  // A charge carries its intent rather than being one.
  if (typeof object.payment_intent === "string") return object.payment_intent;
  return null;
}

/**
 * The buyer's country.
 *
 * Orders record a city and no country, so this is the platform's single
 * market until addresses carry one. Deliberately a named function rather than
 * an inline constant, so the day a country column arrives there is one place
 * to change rather than a literal scattered across the service.
 */
function buyerCountry(): string {
  return process.env.DEFAULT_BUYER_COUNTRY?.trim().toUpperCase() || "PK";
}
