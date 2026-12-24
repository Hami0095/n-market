import { SellerBillingStatus } from "@prisma/client";

/**
 * Where a seller stands with the platform.
 *
 * Pure, and deliberately separate from the queries that gather the figures: it
 * decides nothing about the database and the database decides nothing about
 * it, so the rule can be read, argued with and tested on its own.
 *
 * Deciding what a standing *does* is not this module's job either. It reports;
 * it does not block. Whether an over-limit seller may keep taking orders is a
 * commercial decision, and wiring it into checkout would make it a silent one.
 */
export const CREDIT_STANDING = {
  /** Nothing owed beyond its grace period, and within any limit set. */
  GOOD: "GOOD",
  /** An invoice is past its due date. */
  OVERDUE: "OVERDUE",
  /** Owes more than the agreed limit, whether or not anything is yet due. */
  OVER_LIMIT: "OVER_LIMIT",
  /** The billing profile has been suspended by hand. */
  SUSPENDED: "SUSPENDED",
} as const;

export type CreditStanding =
  (typeof CREDIT_STANDING)[keyof typeof CREDIT_STANDING];

export type CreditPosition = {
  /** Everything issued and not yet settled, in minor units. */
  outstandingMinor: bigint;
  /** The part of that whose grace period has already run out. */
  overdueMinor: bigint;
  /** What the seller may owe before the platform acts. Zero means no limit. */
  creditLimitMinor: bigint;
  /** Whether the profile has been suspended by hand. */
  billingStatus: SellerBillingStatus;
};

export type CreditAssessment = {
  standing: CreditStanding;
  outstandingMinor: bigint;
  overdueMinor: bigint;
  creditLimitMinor: bigint;
  /** How much more the seller could owe before passing the limit, if there is one. */
  headroomMinor: bigint | null;
  /** Plain words, for a seller to read. */
  explanation: string;
};

/**
 * A credit limit of zero means **no limit has been agreed**, not a limit of
 * nothing.
 *
 * A new seller has no limit on their row, and reading that as "may owe
 * nothing" would suspend every seller the moment they made their first sale.
 * A platform that wants to stop a seller owing anything suspends the profile,
 * which says so.
 */
export function hasCreditLimit(creditLimitMinor: bigint): boolean {
  return creditLimitMinor > 0n;
}

export function assessCredit(position: CreditPosition): CreditAssessment {
  const { outstandingMinor, overdueMinor, creditLimitMinor } = position;
  const limited = hasCreditLimit(creditLimitMinor);
  const headroomMinor = limited ? creditLimitMinor - outstandingMinor : null;

  const standing = standingFor(position, limited);

  return {
    standing,
    outstandingMinor,
    overdueMinor,
    creditLimitMinor,
    headroomMinor,
    explanation: explain(standing, position, headroomMinor),
  };
}

function standingFor(
  position: CreditPosition,
  limited: boolean,
): CreditStanding {
  // Suspension is a decision somebody made, so it outranks anything the
  // arithmetic concludes.
  if (position.billingStatus === SellerBillingStatus.SUSPENDED)
    return CREDIT_STANDING.SUSPENDED;

  // Over the limit before overdue: owing too much is the larger fact, and a
  // seller reading one line should be told the worse of the two.
  if (limited && position.outstandingMinor > position.creditLimitMinor)
    return CREDIT_STANDING.OVER_LIMIT;

  if (position.overdueMinor > 0n) return CREDIT_STANDING.OVERDUE;

  return CREDIT_STANDING.GOOD;
}

function explain(
  standing: CreditStanding,
  position: CreditPosition,
  headroomMinor: bigint | null,
): string {
  switch (standing) {
    case CREDIT_STANDING.SUSPENDED:
      return "This billing account is suspended. Get in touch to reopen it.";
    case CREDIT_STANDING.OVER_LIMIT:
      return `This account owes more than its agreed limit of ${money(position.creditLimitMinor)}.`;
    case CREDIT_STANDING.OVERDUE:
      return `${money(position.overdueMinor)} is past its due date.`;
    case CREDIT_STANDING.GOOD:
      if (position.outstandingMinor === 0n)
        return "Nothing is outstanding on this account.";
      return headroomMinor === null
        ? `${money(position.outstandingMinor)} is outstanding and not yet due.`
        : `${money(position.outstandingMinor)} is outstanding, within a limit of ${money(position.creditLimitMinor)}.`;
  }
}

/**
 * Minor units as a decimal string.
 *
 * Integer arithmetic throughout: dividing by 100 in floating point is how a
 * paisa goes missing, and this string is shown to the person being billed.
 */
function money(minor: bigint): string {
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const whole = absolute / 100n;
  const part = absolute % 100n;
  return `${negative ? "-" : ""}${whole}.${part.toString().padStart(2, "0")}`;
}

export { money as formatMinorUnits };
