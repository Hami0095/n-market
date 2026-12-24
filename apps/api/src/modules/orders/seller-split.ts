import {
  fromMinorUnits,
  toMinorUnits,
} from "../../infrastructure/providers/stripe-money";

/**
 * One seller's share of a basket, in the currency's minor units.
 *
 * Every figure here is an integer. Money is never a float in this file: the
 * whole point of splitting is that the parts add back up to the whole, and a
 * float cannot promise that.
 */
export type SellerShare = {
  storeId: string;
  /** What this seller's own items cost. */
  goods: number;
  /** This seller's portion of the order-level delivery fee. */
  deliveryShare: number;
  /** What the buyer is charged for this seller: goods + deliveryShare. */
  amount: number;
  /** The platform's cut of this seller's goods. */
  commission: number;
  /**
   * What the platform keeps out of `amount`.
   *
   * Commission plus the delivery it allocated, because delivery was never the
   * seller's to earn. The seller nets `goods - commission`.
   */
  applicationFee: number;
};

export type SplitInput = {
  currency: string;
  /** Each line's store and its total cost, as a decimal string. */
  lines: ReadonlyArray<{ storeId: string; lineTotal: string }>;
  /** The order-level delivery fee, as a decimal string. */
  deliveryFee: string;
  /** The platform's commission on goods, in basis points. */
  commissionBps: number;
};

/**
 * Splits a basket into one charge per seller.
 *
 * Two invariants, both asserted rather than assumed:
 *
 *   sum(amount)         === goods total + delivery fee
 *   applicationFee      <= amount, for every seller
 *
 * The first matters because the buyer is charged the sum of these and the
 * order says what it costs; a rounding gap means either the buyer is
 * overcharged or the platform collects less than the order records. The
 * second matters because Stripe rejects an application fee larger than the
 * charge, and a seller must never be transferred a negative amount.
 *
 * Delivery is allocated by the largest-remainder method: proportional shares
 * are floored, then the leftover minor units go to the sellers with the
 * largest discarded remainders. That distributes the odd cent instead of
 * dropping it.
 */
export function splitAcrossSellers(input: SplitInput): SellerShare[] {
  if (!input.lines.length) throw new Error("Cannot split an empty basket.");
  if (!Number.isInteger(input.commissionBps) || input.commissionBps < 0)
    throw new Error(
      `Commission must be whole basis points: ${input.commissionBps}`,
    );
  if (input.commissionBps > 10_000)
    throw new Error("Commission cannot exceed the whole of a sale.");

  const currency = input.currency;

  // Grouped in encounter order, so the split is deterministic for one basket
  // rather than depending on how a map happens to iterate.
  const order: string[] = [];
  const goodsByStore = new Map<string, number>();
  for (const line of input.lines) {
    const minor = toMinorUnits(line.lineTotal, currency);
    if (minor < 0) throw new Error("A line cannot cost a negative amount.");
    if (!goodsByStore.has(line.storeId)) {
      goodsByStore.set(line.storeId, 0);
      order.push(line.storeId);
    }
    goodsByStore.set(line.storeId, goodsByStore.get(line.storeId)! + minor);
  }

  const goodsTotal = [...goodsByStore.values()].reduce((a, b) => a + b, 0);
  const delivery = toMinorUnits(input.deliveryFee, currency);
  if (delivery < 0) throw new Error("Delivery cannot cost a negative amount.");

  const deliveryShares = allocate(
    delivery,
    order.map((storeId) => goodsByStore.get(storeId)!),
    goodsTotal,
  );

  const shares: SellerShare[] = order.map((storeId, index) => {
    const goods = goodsByStore.get(storeId)!;
    const deliveryShare = deliveryShares[index];
    // Floored, so rounding favours the seller rather than the platform.
    const commission = Math.floor((goods * input.commissionBps) / 10_000);
    return {
      storeId,
      goods,
      deliveryShare,
      amount: goods + deliveryShare,
      commission,
      applicationFee: commission + deliveryShare,
    };
  });

  const charged = shares.reduce((sum, s) => sum + s.amount, 0);
  if (charged !== goodsTotal + delivery)
    throw new Error(
      `Split does not add up: charging ${charged} for an order of ${goodsTotal + delivery}`,
    );
  for (const share of shares)
    if (share.applicationFee > share.amount)
      throw new Error(
        `Platform fee ${share.applicationFee} exceeds the ${share.amount} charged for store ${share.storeId}`,
      );

  return shares;
}

/**
 * Hands out `total` minor units in proportion to `weights`.
 *
 * Returns integers summing exactly to `total`, even when the proportions do
 * not divide evenly and when every weight is zero.
 */
function allocate(
  total: number,
  weights: readonly number[],
  weightTotal: number,
): number[] {
  if (total === 0) return weights.map(() => 0);

  if (weightTotal === 0) {
    // Nothing to weigh by: spread evenly, earliest sellers taking the
    // remainder, so the figures still add up.
    const each = Math.floor(total / weights.length);
    const shares = weights.map(() => each);
    for (let i = 0; i < total - each * weights.length; i += 1) shares[i] += 1;
    return shares;
  }

  const exact = weights.map((weight) => (total * weight) / weightTotal);
  const shares = exact.map((value) => Math.floor(value));
  let remaining = total - shares.reduce((a, b) => a + b, 0);

  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  for (const { index } of byRemainder) {
    if (remaining <= 0) break;
    shares[index] += 1;
    remaining -= 1;
  }

  return shares;
}

/** Renders a minor-unit figure back as the decimal string the database stores. */
export function asDecimal(minor: number, currency: string): string {
  return fromMinorUnits(minor, currency);
}
