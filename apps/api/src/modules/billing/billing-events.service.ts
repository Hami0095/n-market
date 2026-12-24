import { Injectable, Logger } from "@nestjs/common";
import { Prisma, type BillingEvent } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

/**
 * The kinds of event the billing domain records.
 *
 * Named here so a typo produces a compile error rather than an event nobody
 * will ever query for. The column is free-form, like a ledger transaction's
 * kind: the audit trail does not need a closed catalogue to stay truthful.
 */
export const BILLING_EVENT = {
  INVOICE_ISSUED: "INVOICE_ISSUED",
  INVOICE_VOIDED: "INVOICE_VOIDED",
  PAYMENT_RECORDED: "PAYMENT_RECORDED",
  PAYMENT_CONFIRMED: "PAYMENT_CONFIRMED",
  PAYMENT_REJECTED: "PAYMENT_REJECTED",
  PAYMENT_REVERSED: "PAYMENT_REVERSED",
  PAYOUT_INSTRUCTED: "PAYOUT_INSTRUCTED",
  PAYOUT_PAID: "PAYOUT_PAID",
  PAYOUT_FAILED: "PAYOUT_FAILED",
  SETTLEMENT_RUN_COMPLETED: "SETTLEMENT_RUN_COMPLETED",
  CREDIT_LIMIT_EXCEEDED: "CREDIT_LIMIT_EXCEEDED",
  CONSENT_ACCEPTED: "CONSENT_ACCEPTED",
  CONSENT_WITHDRAWN: "CONSENT_WITHDRAWN",
} as const;

export type BillingEventKind =
  (typeof BILLING_EVENT)[keyof typeof BILLING_EVENT];

/**
 * The billing audit trail, and the queue notifications are drawn from.
 *
 * One table for both on purpose. A separate queue would be a second record of
 * the same facts that could disagree with the first, and the question a
 * support conversation actually asks — "was this seller told, and when?" — is
 * answered by `notifiedAt` sitting on the event itself.
 *
 * Append-only, enforced by trigger. Recording an event must never be able to
 * fail the operation it describes, so `record` swallows its own errors and
 * logs them: a payment that was confirmed and not logged is bad, but a payment
 * that was refused because the log was full is worse.
 */
@Injectable()
export class BillingEventsService {
  private readonly logger = new Logger(BillingEventsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    kind: BillingEventKind;
    storeId?: string | null;
    occurredAt?: Date;
    actorId?: string | null;
    payload?: Record<string, unknown>;
    client?: Prisma.TransactionClient;
  }): Promise<BillingEvent | null> {
    const db = input.client ?? this.prisma;

    try {
      return await db.billingEvent.create({
        data: {
          kind: input.kind,
          storeId: input.storeId ?? null,
          occurredAt: input.occurredAt ?? new Date(),
          actorId: input.actorId ?? null,
          payload: serialise(input.payload),
        },
      });
    } catch (error) {
      // Deliberately not rethrown, and deliberately not swallowed silently
      // either: see the class comment.
      this.logger.error(
        `Could not record billing event ${input.kind} for store ${input.storeId ?? "platform"}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  /** A store's billing history, most recent first. */
  async history(storeId: string, limit = 100): Promise<BillingEvent[]> {
    return this.prisma.billingEvent.findMany({
      where: { storeId },
      orderBy: { occurredAt: "desc" },
      take: limit,
    });
  }

  /**
   * Events nobody has been told about yet.
   *
   * Only the kinds a seller should actually hear about. An audit trail holds
   * plenty that is of no interest to the person it concerns, and sending all
   * of it would train them to ignore the ones that matter.
   */
  async pendingNotifications(limit = 100): Promise<BillingEvent[]> {
    return this.prisma.billingEvent.findMany({
      where: {
        notifiedAt: null,
        storeId: { not: null },
        kind: { in: [...NOTIFIABLE] },
      },
      orderBy: { occurredAt: "asc" },
      take: limit,
    });
  }

  /**
   * Marks events as notified.
   *
   * Called after the message is away, never before: an event marked notified
   * on a send that then failed is a seller who is never told. The reverse — a
   * message sent twice because the mark failed — is an annoyance, and that is
   * the right way round for this to break.
   */
  async markNotified(eventIds: string[], at: Date = new Date()): Promise<void> {
    if (!eventIds.length) return;
    await this.prisma.billingEvent.updateMany({
      where: { id: { in: eventIds }, notifiedAt: null },
      data: { notifiedAt: at },
    });
  }
}

/** Which events are worth telling a seller about. */
export const NOTIFIABLE: readonly BillingEventKind[] = [
  BILLING_EVENT.INVOICE_ISSUED,
  BILLING_EVENT.INVOICE_VOIDED,
  BILLING_EVENT.PAYMENT_CONFIRMED,
  BILLING_EVENT.PAYMENT_REJECTED,
  BILLING_EVENT.PAYOUT_PAID,
  BILLING_EVENT.PAYOUT_FAILED,
  BILLING_EVENT.CREDIT_LIMIT_EXCEEDED,
];

/**
 * Makes a payload safe to store as JSON.
 *
 * Bigints do not survive `JSON.stringify`, and a money figure is the thing
 * most likely to be in one of these payloads, so they are rendered as strings
 * rather than being allowed to throw at the moment somebody most needs the
 * record written.
 */
function serialise(
  payload?: Record<string, unknown>,
): Prisma.InputJsonValue | undefined {
  if (!payload) return undefined;

  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload))
    safe[key] =
      typeof value === "bigint"
        ? value.toString()
        : value instanceof Date
          ? value.toISOString()
          : value;

  return safe as Prisma.InputJsonValue;
}
