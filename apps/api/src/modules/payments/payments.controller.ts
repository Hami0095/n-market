import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { PaymentsService } from "./payments.service";
import type { Request } from "express";

/** An Express request with the raw body Nest captured for signature checks. */
type RawBodyRequest = Request & { rawBody?: Buffer };

/**
 * Paying for an order.
 *
 * Two endpoints with deliberately opposite trust models. Starting a payment
 * needs a logged-in customer who owns the order, and takes no amount — the
 * price comes from the order row. The webhook takes no session at all,
 * because the provider has none; it is authenticated by its signature over
 * the exact bytes received, which is why it reads the raw body.
 */
@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /**
   * Starts payment for one of the caller's own orders.
   *
   * Returns the provider reference and whatever the client needs to finish —
   * never a key or secret belonging to this server.
   */
  @Post("orders/:orderId/intent")
  @UseGuards(AccessTokenGuard)
  startPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
  ) {
    return this.payments.startPayment(user.userId, orderId);
  }

  /**
   * Receives a provider's webhook.
   *
   * Always answers 200 once the signature verifies and the event is recorded,
   * including for a duplicate: a provider that is told "error" retries, and
   * retrying an event already handled is pointless noise. A bad signature is
   * the one case that gets a 4xx.
   */
  @Post("webhook/:provider")
  @HttpCode(200)
  handleWebhook(
    @Param("provider") provider: string,
    @Req() request: RawBodyRequest,
  ) {
    const rawBody = request.rawBody;
    if (!rawBody)
      // Without the exact bytes the provider signed, no signature can be
      // checked, so nothing here may be trusted or acted on.
      throw new BadRequestException("Raw request body unavailable.");

    return this.payments.handleWebhook(
      provider,
      rawBody,
      request.headers as Record<string, string | undefined>,
    );
  }

  /**
   * Settles payments a webhook never resolved.
   *
   * A provider retries a failed delivery for a while and then stops. Without this,
   * a buyer whose webhook was missed stays charged with an order nobody ever
   * confirms. Meant to be called on a schedule -- a Vercel Cron entry, a cron
   * job, a CI timer -- not by a person.
   *
   * There is no session here, for the same reason the webhook has none: the
   * caller is a machine. It is authenticated by a shared key compared in
   * constant time. With no key configured the route does not exist at all,
   * rather than standing open.
   */
  @Post("reconcile")
  @HttpCode(200)
  reconcile(
    @Headers("x-reconcile-key") presented: string | undefined,
    @Query("olderThanMinutes") olderThanMinutes?: string,
    @Query("limit") limit?: string,
  ) {
    const expected = process.env.PAYMENT_RECONCILE_KEY?.trim();
    if (!expected) throw new NotFoundException();
    if (!presented || !constantTimeEquals(presented, expected))
      throw new UnauthorizedException("Invalid reconciliation key.");

    return this.payments.reconcilePending({
      olderThanMinutes: positiveInt(olderThanMinutes),
      limit: positiveInt(limit),
    });
  }
}

/** Compares without leaking, through timing, how much of a key was right. */
function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function positiveInt(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}
