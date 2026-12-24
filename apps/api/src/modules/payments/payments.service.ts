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
  /**
   * Starts payment for an order, as one charge per seller.
   *
   * A destination charge carries exactly one destination, so a basket
   * spanning two sellers is two charges. Each is created against its own
   * `Payment` row and its own idempotency key, so replaying checkout returns
   * the same intents rather than charging the buyer again.
   *
   * Amounts come from the `Payment` rows written when the order was placed.
   * Nothing here recomputes a price, and nothing takes one from the caller.
   */
  async startPayment(userId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payments: {
          orderBy: { createdAt: "asc" },
          include: { sellerOrder: { select: { storeId: true } } },
        },
      },
    });

    if (!order || order.customerId !== userId)
      // Same answer whether it does not exist or belongs to someone else, so
      // this cannot be used to discover other customers' order ids.
      throw new NotFoundException("Order not found.");

    if (order.status === OrderStatus.CANCELLED)
      throw new BadRequestException("This order was cancelled.");

    if (!order.payments.length)
      throw new BadRequestException("This order has no payment.");

    if (order.paymentMethod === "COD")
      throw new BadRequestException(
        "Cash on delivery orders are not paid online.",
      );

    const outstanding = order.payments.filter(
      (payment) => payment.status !== PaymentStatus.PAID,
    );
    if (!outstanding.length)
      throw new ConflictException("This order is already paid.");

    const provider = this.selectProvider(order.currency);

    // SellerOrder carries only a store id, so the stores are read here in one
    // query rather than one per charge.
    const storeIds = outstanding
      .map((payment) => payment.sellerOrder?.storeId)
      .filter((id): id is string => Boolean(id));
    const stores = storeIds.length
      ? await this.prisma.store.findMany({
          where: { id: { in: storeIds } },
          select: {
            id: true,
            name: true,
            stripeAccountId: true,
            stripeTransfersActive: true,
          },
        })
      : [];
    const storeById = new Map(stores.map((store) => [store.id, store]));

    const charges = [];
    for (const payment of outstanding) {
      const storeId = payment.sellerOrder?.storeId;
      const store = storeId ? (storeById.get(storeId) ?? null) : null;

      // Route to the seller's connected account only when the provider will
      // actually move money to it. An account that exists but cannot receive
      // transfers is not a destination; charging to it would leave the funds
      // stranded, so the charge stays on the platform balance and settlement
      // handles that seller as it does today.
      const destination =
        store?.stripeAccountId && store.stripeTransfersActive
          ? {
              accountId: store.stripeAccountId,
              applicationFee: payment.platformFee.toFixed(2),
            }
          : undefined;

      let intent;
      try {
        intent = await provider.createIntent({
          orderId: order.id,
          money: {
            amount: payment.amount.toFixed(2),
            currency: order.currency,
          },
          buyerCountry: buyerCountry(),
          method: "CARD",
          // Scoped to this payment, so the sellers' charges never share a key.
          attemptKey: payment.id,
          ...(destination ? { destination } : {}),
        });
      } catch (error) {
        throw this.asHttp(error);
      }

      // The provider returns the same intent when a checkout is replayed, so
      // the attempt is already recorded and a second row would only duplicate
      // it. Two simultaneous replays could still race past this check; the
      // cost is a duplicate audit row, never a duplicate charge.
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

      charges.push({
        paymentId: payment.id,
        storeId: store?.id ?? null,
        storeName: store?.name ?? null,
        amount: payment.amount.toFixed(2),
        currency: order.currency,
        reference: intent.providerReference,
        status: intent.status,
        clientAction: intent.clientAction,
      });
    }

    return { orderId: order.id, charges };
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

    await this.settle({
      paymentId: transaction.paymentId,
      orderId: transaction.payment.orderId,
      providerReference: intentId,
      // The payment status this event implies, in the same vocabulary
      // startPayment writes. The provider's own event type is already
      // recorded against its event id in webhook_events, so storing it here
      // too would put two vocabularies in one column.
      status: statusFor(eventType),
      payload,
    });
  }

  /**
   * Moves a payment and its order to a settled state, in one transaction.
   *
   * The webhook and the reconciler both end here on purpose: two code paths
   * writing the same money state is how they drift apart, and an order that
   * is paid but not confirmed is exactly the bug this guards against.
   */
  private async settle(move: {
    paymentId: string;
    orderId: string;
    providerReference: string;
    status: PaymentStatus;
    payload?: unknown;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: move.paymentId },
        data: { status: move.status },
      });

      await tx.paymentTransaction.create({
        data: {
          paymentId: move.paymentId,
          providerReference: move.providerReference,
          status: move.status,
          ...(move.payload === undefined
            ? {}
            : { rawPayload: move.payload as Prisma.InputJsonValue }),
        },
      });

      if (move.status === PaymentStatus.PAID)
        await tx.order.update({
          where: { id: move.orderId },
          data: { status: OrderStatus.CONFIRMED },
        });
    });
  }

  /**
   * Re-reads the provider for payments a webhook never resolved.
   *
   * A missed webhook leaves a buyer charged and an order unconfirmed, and
   * nothing in the system recovers from that on its own: Stripe retries for a
   * while and then gives up. This asks the provider what really happened and
   * applies it, which is the same question `verifyStatus` answers for the
   * payment page.
   *
   * It is deliberately conservative. It only looks at attempts old enough that
   * a webhook should already have arrived, and it refuses to mark an order
   * paid when the amount the provider settled is not the amount the order
   * asked for -- that mismatch is reported, never quietly accepted.
   */
  async reconcilePending(
    options: { olderThanMinutes?: number; limit?: number } = {},
  ) {
    const olderThanMinutes = options.olderThanMinutes ?? 10;
    const limit = Math.min(options.limit ?? 100, 500);
    const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);

    const stale = await this.prisma.paymentTransaction.findMany({
      where: {
        status: PaymentStatus.PENDING,
        createdAt: { lt: cutoff },
        providerReference: { not: null },
        payment: {
          status: PaymentStatus.PENDING,
          order: { status: { not: OrderStatus.CANCELLED } },
        },
      },
      orderBy: { createdAt: "asc" },
      take: limit,
      select: {
        providerReference: true,
        paymentId: true,
        payment: {
          select: {
            orderId: true,
            // The amount THIS charge was for, not the order's. An order
            // spanning several sellers is several charges, and each one
            // settles for its own seller's share.
            amount: true,
            order: { select: { currency: true } },
          },
        },
      },
    });

    // One attempt per payment: a replayed checkout can leave several.
    const seen = new Set<string>();
    const summary = {
      examined: 0,
      confirmed: 0,
      failed: 0,
      stillPending: 0,
      mismatched: 0,
      unreachable: 0,
    };

    for (const attempt of stale) {
      if (seen.has(attempt.paymentId)) continue;
      seen.add(attempt.paymentId);
      summary.examined += 1;

      const reference = attempt.providerReference as string;
      const order = attempt.payment.order;

      let result;
      try {
        result = await this.selectProvider(order.currency).verifyStatus(
          reference,
        );
      } catch (error) {
        summary.unreachable += 1;
        this.logger.error(
          `Could not read ${reference} from the provider: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
        continue;
      }

      if (result.status === PaymentStatus.PENDING) {
        summary.stillPending += 1;
        continue;
      }

      if (result.status === PaymentStatus.PAID) {
        // What this seller's charge was for. Comparing against the order
        // total would refuse every charge on a multi-seller basket, because
        // no single charge is ever the whole order.
        const expected = attempt.payment.amount.toFixed(2);
        const settled = result.settled;
        if (
          !settled ||
          settled.amount !== expected ||
          settled.currency !== order.currency
        ) {
          // Never confirm an order against an amount nobody can account for.
          summary.mismatched += 1;
          this.logger.error(
            `Refusing to settle ${reference}: provider reports ` +
              `${settled ? `${settled.amount} ${settled.currency}` : "no amount"}, ` +
              `payment ${attempt.paymentId} on order ${attempt.payment.orderId} ` +
              `expects ${expected} ${order.currency}`,
          );
          continue;
        }
      }

      await this.settle({
        paymentId: attempt.paymentId,
        orderId: attempt.payment.orderId,
        providerReference: reference,
        status: result.status,
      });

      if (result.status === PaymentStatus.PAID) summary.confirmed += 1;
      else summary.failed += 1;

      this.logger.log(
        `Reconciled ${reference}: ${result.status} (no webhook had resolved it)`,
      );
    }

    if (summary.examined)
      this.logger.log(`Reconciliation: ${JSON.stringify(summary)}`);
    return summary;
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
