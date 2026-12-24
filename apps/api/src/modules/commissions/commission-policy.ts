/**
 * What the platform charges a seller, and when.
 *
 * The rate is a flat amount per item sold, in the currency's minor units:
 * PKR 1 per item is 100. A flat per-item fee rather than a percentage is a
 * business decision, and this module exists so that decision lives in one
 * place instead of being spread across checkout, invoicing and reporting.
 *
 * Two rules the rest of the system depends on:
 *
 *   1. The rate is configurable, and the rate in force when an order is
 *      placed is snapshotted onto each order item. Changing the rate never
 *      restates an order that already exists.
 *   2. Commission is *earned* on confirmed delivery, not at placement. An
 *      undelivered order has earned the platform nothing.
 *
 * Pure. No database, no clock, no environment beyond the one reader below.
 */

/** PKR 1 per item, as paisa. The rate the marketplace launched with. */
export const DEFAULT_COMMISSION_PER_UNIT_MINOR = 100;

export class CommissionRateError extends Error {}

/**
 * The rate currently in force, read from `PLATFORM_COMMISSION_PER_ITEM_MINOR`.
 *
 * Refuses a malformed value rather than falling back to the default. A typo in
 * a deployment variable should stop the deployment, not quietly bill every
 * seller the wrong amount for a month.
 */
export function configuredCommissionPerUnitMinor(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env.PLATFORM_COMMISSION_PER_ITEM_MINOR?.trim();
  if (raw === undefined || raw === "") return DEFAULT_COMMISSION_PER_UNIT_MINOR;

  if (!/^\d+$/.test(raw))
    throw new CommissionRateError(
      `PLATFORM_COMMISSION_PER_ITEM_MINOR must be a whole number of minor units, got "${raw}"`,
    );

  return Number(raw);
}

export function assertValidRate(perUnitMinor: number): void {
  if (!Number.isInteger(perUnitMinor) || perUnitMinor < 0)
    throw new CommissionRateError(
      `Commission per item must be a whole, non-negative number of minor units, got ${perUnitMinor}`,
    );
}

export type CommissionableLine = {
  quantity: number;
  /** The rate snapshotted onto this line when the order was placed. */
  perUnitMinor: number;
};

/**
 * What the platform charges across a set of lines, in minor units.
 *
 * Each line is charged at the rate snapshotted onto it, so a basket placed
 * across a rate change still bills every line at the rate it was sold under.
 */
export function commissionForLines(
  lines: readonly CommissionableLine[],
): number {
  let total = 0;
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 0)
      throw new CommissionRateError(
        `A line's quantity must be a whole, non-negative number, got ${line.quantity}`,
      );
    assertValidRate(line.perUnitMinor);
    total += line.perUnitMinor * line.quantity;
  }
  return total;
}

/**
 * The commission a seller actually owes on goods worth `goodsMinor`.
 *
 * Capped at the value of the goods. A flat per-item fee can otherwise exceed
 * what a cheap item sold for — PKR 1 on an item priced at PKR 0.50 — which
 * would leave the seller owing more than they earned and would make the
 * platform fee larger than the amount charged to the buyer. The cap is in the
 * seller's favour and is applied per seller, not per item, so a basket of one
 * cheap and one ordinary item is not penalised.
 */
export function cappedCommission(
  commissionMinor: number,
  goodsMinor: number,
): number {
  assertValidRate(commissionMinor);
  if (!Number.isInteger(goodsMinor) || goodsMinor < 0)
    throw new CommissionRateError(
      `Goods must be a whole, non-negative number of minor units, got ${goodsMinor}`,
    );
  return Math.min(commissionMinor, goodsMinor);
}
