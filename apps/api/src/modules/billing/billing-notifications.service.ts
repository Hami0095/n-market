import { Injectable, Logger } from "@nestjs/common";
import type { BillingEvent } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { BillingEventsService } from "./billing-events.service";
import { formatMinorUnits } from "./credit-standing";

export type BillingNotification = {
  eventId: string;
  storeId: string;
  to: string;
  subject: string;
  body: string;
};

/**
 * Turning billing events into messages a seller can read.
 *
 * Composes and dispatches; it does not decide what is notifiable — that is on
 * the event service, next to the audit trail it draws from.
 *
 * **No transport is wired in.** There is no mail provider configured for this
 * platform, so `dispatch` composes the messages, logs them and marks the
 * events notified. A real transport is a single call inside `send`, and until
 * one exists this is honest about having sent nothing: it does not claim to
 * have delivered anything it has not.
 */
@Injectable()
export class BillingNotificationsService {
  private readonly logger = new Logger(BillingNotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: BillingEventsService,
  ) {}

  /**
   * Composes and sends everything outstanding.
   *
   * Events are marked notified only after `send` returns, so a transport
   * failure leaves them to be picked up next time. The other way round would
   * mean a seller is never told, which is the worse failure: a message sent
   * twice is an annoyance.
   */
  async dispatch(limit = 100): Promise<BillingNotification[]> {
    const pending = await this.events.pendingNotifications(limit);
    if (!pending.length) return [];

    const sent: BillingNotification[] = [];

    for (const event of pending) {
      const notification = await this.compose(event);
      // A seller with no billing email is not an error. Nothing can be sent,
      // and the event stays unnotified so it goes out when one is added.
      if (!notification) continue;

      try {
        await this.send(notification);
        sent.push(notification);
      } catch (error) {
        this.logger.error(
          `Could not send ${event.kind} for store ${event.storeId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.events.markNotified(sent.map((row) => row.eventId));
    return sent;
  }

  /** Composes one message, or nothing when there is nowhere to send it. */
  async compose(event: BillingEvent): Promise<BillingNotification | null> {
    if (!event.storeId) return null;

    const profile = await this.prisma.sellerBillingProfile.findUnique({
      where: { storeId: event.storeId },
      select: { billingEmail: true, legalName: true },
    });
    if (!profile?.billingEmail) return null;

    const payload = (event.payload ?? {}) as Record<string, string>;
    const written = wording(event.kind, payload, profile.legalName);

    return {
      eventId: event.id,
      storeId: event.storeId,
      to: profile.billingEmail,
      subject: written.subject,
      body: written.body,
    };
  }

  /**
   * Hands a composed message to a transport.
   *
   * There is none. Logged at debug so a developer can see what would have gone
   * out, and deliberately without the recipient's address: a seller's email is
   * personal data and does not belong in a log.
   */
  private async send(notification: BillingNotification): Promise<void> {
    this.logger.debug(
      `Billing notification for store ${notification.storeId}: ${notification.subject}`,
    );
  }
}

/**
 * What each event says to a seller.
 *
 * Plain words and no jargon: the reader runs a shop, not a finance team. Money
 * is rendered from minor units by integer arithmetic, so the figure in the
 * message is the figure in the database to the paisa.
 */
function wording(
  kind: string,
  payload: Record<string, string>,
  legalName: string,
): { subject: string; body: string } {
  const amount = payload.amountMinor
    ? formatMinorUnits(BigInt(payload.amountMinor))
    : null;

  switch (kind) {
    case "INVOICE_ISSUED":
      return {
        subject: `Your statement ${payload.number ?? ""}`.trim(),
        body:
          `${legalName}, your statement for the week is ready.` +
          (amount ? ` It comes to PKR ${amount}.` : "") +
          (payload.dueAt
            ? ` It is due by ${payload.dueAt.slice(0, 10)}.`
            : "") +
          ` You can see the detail in your seller portal under Billing.`,
      };
    case "INVOICE_VOIDED":
      return {
        subject: `Statement ${payload.number ?? ""} has been withdrawn`.trim(),
        body:
          `${legalName}, we have withdrawn statement ${payload.number ?? ""}.` +
          (payload.reason ? ` Reason: ${payload.reason}.` : "") +
          ` You do not need to do anything; a corrected statement will follow if one is due.`,
      };
    case "PAYMENT_CONFIRMED":
      return {
        subject: "We have received your payment",
        body:
          `${legalName}, we have confirmed your payment${
            amount ? ` of PKR ${amount}` : ""
          }${payload.reference ? ` (${payload.reference})` : ""}.` +
          ` Thank you — your balance has been updated.`,
      };
    case "PAYMENT_REJECTED":
      return {
        subject: "We could not find your payment",
        body:
          `${legalName}, we could not match the payment you told us about${
            payload.reference ? ` (${payload.reference})` : ""
          }.` +
          (payload.reason ? ` ${payload.reason}.` : "") +
          ` Nothing has been taken from your balance. Please check the reference and let us know.`,
      };
    case "PAYOUT_PAID":
      return {
        subject: "Your payout is on its way",
        body: `${legalName}, your payout${
          amount ? ` of PKR ${amount}` : ""
        } has been confirmed by our payments partner.`,
      };
    case "PAYOUT_FAILED":
      return {
        subject: "Your payout did not go through",
        body:
          `${legalName}, your payout${amount ? ` of PKR ${amount}` : ""} did not go through.` +
          ` The amount is still owed to you and nothing has been lost.` +
          (payload.reason ? ` Reason: ${payload.reason}.` : ""),
      };
    case "CREDIT_LIMIT_EXCEEDED":
      return {
        subject: "Your account is over its limit",
        body:
          `${legalName}, your account owes more than its agreed limit.` +
          (amount ? ` The balance is PKR ${amount}.` : "") +
          ` Please settle what is outstanding so your shop is not interrupted.`,
      };
    default:
      return {
        subject: "An update on your billing",
        body: `${legalName}, there has been an update on your billing account. See your seller portal for the detail.`,
      };
  }
}
