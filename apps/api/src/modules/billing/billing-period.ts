/**
 * Weekly billing periods.
 *
 * All arithmetic is in UTC. A period is **half-open**: `start` is included and
 * `end` is not, so consecutive periods tile the timeline without a gap and
 * without an instant belonging to two of them. An event at exactly midnight on
 * the boundary belongs to the week beginning, not the week ending.
 *
 * Pure. No database, no clock of its own.
 */

export type BillingPeriod = {
  /** Inclusive. */
  start: Date;
  /** Exclusive. */
  end: Date;
};

export class BillingPeriodError extends Error {}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export function assertWeekday(weekday: number): void {
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7)
    throw new BillingPeriodError(
      `A settlement weekday is 1 (Monday) to 7 (Sunday), got ${weekday}`,
    );
}

/** The ISO weekday of a date in UTC: 1 is Monday, 7 is Sunday. */
export function isoWeekday(at: Date): number {
  const day = at.getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * The start of the billing week that `at` falls in.
 *
 * Midnight UTC on the most recent `weekday` at or before `at`.
 */
export function weekStart(at: Date, weekday: number): Date {
  assertWeekday(weekday);
  const midnight = Date.UTC(
    at.getUTCFullYear(),
    at.getUTCMonth(),
    at.getUTCDate(),
  );
  const back = (isoWeekday(at) - weekday + 7) % 7;
  return new Date(midnight - back * DAY_MS);
}

/**
 * The last week that has finished as of `now`.
 *
 * A period is billed once it is over, never while it is running: an invoice
 * drafted mid-week would be a statement of a period that is still changing,
 * and the delivery confirmed an hour later would have nowhere to go.
 */
export function lastCompleteWeek(now: Date, weekday: number): BillingPeriod {
  const end = weekStart(now, weekday);
  return { start: new Date(end.getTime() - WEEK_MS), end };
}

/** The week `at` falls in, finished or not. */
export function weekContaining(at: Date, weekday: number): BillingPeriod {
  const start = weekStart(at, weekday);
  return { start, end: new Date(start.getTime() + WEEK_MS) };
}

export function isComplete(period: BillingPeriod, now: Date): boolean {
  return period.end.getTime() <= now.getTime();
}

export function assertPeriod(period: BillingPeriod): void {
  if (!(period.end.getTime() > period.start.getTime()))
    throw new BillingPeriodError(
      `A billing period runs forwards: ${period.start.toISOString()} to ${period.end.toISOString()}`,
    );
}

/**
 * The reference an invoice for this store and period carries.
 *
 * Derived rather than drawn from a sequence, so drafting the same period twice
 * produces the same number and the second draft updates the first instead of
 * creating a parallel statement. The store is shortened to eight characters of
 * its id, which is enough to tell one store's invoices from another's in a
 * filename without putting a full identifier on a document.
 */
export function invoiceNumber(storeId: string, period: BillingPeriod): string {
  assertPeriod(period);
  const start = period.start;
  const stamp = [
    start.getUTCFullYear(),
    `${start.getUTCMonth() + 1}`.padStart(2, "0"),
    `${start.getUTCDate()}`.padStart(2, "0"),
  ].join("");
  return `INV-${stamp}-${storeId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}
