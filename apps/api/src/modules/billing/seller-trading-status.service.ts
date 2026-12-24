import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { BILLING_EVENT, BillingEventsService } from "./billing-events.service";
import { CREDIT_STANDING, type CreditStanding } from "./credit-standing";
import { SellerCreditService } from "./seller-credit.service";

/**
 * What the platform does about a seller who owes too much.
 *
 * Three settings, because the right answer is commercial and not technical:
 *
 * - `off` (the default) — standing is reported and nothing is blocked.
 * - `warn` — a seller over their limit has it recorded against them, and
 *   trading continues.
 * - `block` — a seller over their limit, or suspended, cannot take new orders.
 *
 * Default `off` deliberately. A platform that started refusing orders because
 * an environment variable was absent would cost its sellers money for a
 * deployment detail, and the failure would look like a bug in checkout.
 */
export type CreditEnforcement = "off" | "warn" | "block";

export function configuredEnforcement(
  env: NodeJS.ProcessEnv = process.env,
): CreditEnforcement {
  const value = env.BILLING_CREDIT_ENFORCEMENT?.trim().toLowerCase();
  return value === "block" || value === "warn" ? value : "off";
}

export type TradingDecision = {
  mayTrade: boolean;
  standing: CreditStanding;
  /** Something a buyer could be shown. Never names a figure the seller owes. */
  reason: string | null;
};

/** Standings that stop trading when enforcement is set to `block`. */
const BLOCKING: readonly CreditStanding[] = [
  CREDIT_STANDING.OVER_LIMIT,
  CREDIT_STANDING.SUSPENDED,
];

/**
 * Whether a seller may take new orders.
 *
 * Lives in billing because it is a billing rule, and is called from checkout
 * through an explicit service rather than by reaching into billing's tables.
 *
 * **It never reveals what a seller owes to a buyer.** A shopper told "this
 * shop owes PKR 4,000" has been handed somebody else's financial position for
 * no reason, so the reason returned here is deliberately vague about money and
 * the detail stays in the seller's own portal.
 */
@Injectable()
export class SellerTradingStatusService {
  private readonly logger = new Logger(SellerTradingStatusService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly credit: SellerCreditService,
    private readonly events: BillingEventsService,
  ) {}

  async decide(storeId: string): Promise<TradingDecision> {
    const enforcement = configuredEnforcement();
    const assessment = await this.credit.standingFor(storeId);
    const over = BLOCKING.includes(assessment.standing);

    if (over) {
      // Recorded whatever the setting, so switching enforcement on later is
      // not the first time anybody finds out which sellers it would affect.
      await this.events.record({
        kind: BILLING_EVENT.CREDIT_LIMIT_EXCEEDED,
        storeId,
        payload: {
          standing: assessment.standing,
          amountMinor: assessment.outstandingMinor,
          enforcement,
        },
      });

      this.logger.warn(
        `Store ${storeId} is ${assessment.standing} (enforcement: ${enforcement})`,
      );
    }

    if (enforcement !== "block" || !over)
      return { mayTrade: true, standing: assessment.standing, reason: null };

    return {
      mayTrade: false,
      standing: assessment.standing,
      reason:
        assessment.standing === CREDIT_STANDING.SUSPENDED
          ? "This shop is not taking orders at the moment."
          : "This shop is not taking orders at the moment. Please try again soon.",
    };
  }

  /**
   * Checks every seller in a basket at once.
   *
   * Returns the stores that cannot trade rather than throwing on the first, so
   * a buyer is told everything that is wrong with their basket in one go
   * instead of discovering it one item at a time.
   */
  async blocked(
    storeIds: readonly string[],
  ): Promise<Array<{ storeId: string; reason: string }>> {
    if (configuredEnforcement() !== "block") return [];

    const blocked: Array<{ storeId: string; reason: string }> = [];
    for (const storeId of new Set(storeIds)) {
      const decision = await this.decide(storeId);
      if (!decision.mayTrade && decision.reason)
        blocked.push({ storeId, reason: decision.reason });
    }
    return blocked;
  }
}
