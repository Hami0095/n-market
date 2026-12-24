import { LedgerDirection } from "@prisma/client";

/**
 * One side of a posting, as the caller describes it.
 *
 * `amountMinor` is a bigint and always positive: the direction carries the
 * sign. A negative credit that reads as a debit in one query and a credit in
 * another is the single easiest way to make a ledger lie, so it is refused
 * here and again by a CHECK constraint in the database.
 */
export type PostingLine = {
  accountId: string;
  direction: LedgerDirection;
  amountMinor: bigint;
};

export type PostingRequest = {
  /** Makes the posting exactly-once. The same key never posts twice. */
  idempotencyKey: string;
  kind: string;
  currency: string;
  /** When the event happened in the business, not when it was written. */
  occurredAt: Date;
  description: string;
  lines: readonly PostingLine[];
  metadata?: Record<string, unknown>;
  /** Set when this posting exists to undo an earlier transaction. */
  reversesId?: string;
};

export class UnbalancedPostingError extends Error {}

/**
 * Checks a posting before it reaches the database.
 *
 * The database enforces all of this too, by trigger and constraint. This
 * function exists so a caller gets a message naming what it got wrong instead
 * of a Postgres error, and so a test can prove the rule without a database.
 * It is not the enforcement; it is the explanation.
 *
 * Throws rather than returning a result, because there is no sensible partial
 * outcome: an unbalanced posting is not a posting.
 */
export function assertBalanced(lines: readonly PostingLine[]): void {
  if (lines.length < 2)
    throw new UnbalancedPostingError(
      `A double entry needs at least two sides, got ${lines.length}`,
    );

  for (const line of lines) {
    if (line.amountMinor <= 0n)
      throw new UnbalancedPostingError(
        `Entry amounts are positive and the direction carries the sign; got ${line.amountMinor} for account ${line.accountId}`,
      );
  }

  const debits = sumSide(lines, LedgerDirection.DEBIT);
  const credits = sumSide(lines, LedgerDirection.CREDIT);

  if (debits === 0n || credits === 0n)
    throw new UnbalancedPostingError(
      `A posting needs both a debit and a credit side; got ${debits} debited and ${credits} credited`,
    );

  if (debits !== credits)
    throw new UnbalancedPostingError(
      `Posting does not balance: ${debits} debited against ${credits} credited`,
    );
}

export function sumSide(
  lines: readonly PostingLine[],
  direction: LedgerDirection,
): bigint {
  return lines
    .filter((line) => line.direction === direction)
    .reduce((total, line) => total + line.amountMinor, 0n);
}

/**
 * The lines that undo a posting: the same accounts and amounts, each on the
 * opposite side.
 *
 * A reversal is a new transaction, never an edit. The original stays in the
 * book and both are visible, which is the whole point — an auditor can see
 * that a mistake was made and how it was corrected, rather than finding a
 * history that has been tidied.
 */
export function reverseLines(lines: readonly PostingLine[]): PostingLine[] {
  return lines.map((line) => ({
    accountId: line.accountId,
    amountMinor: line.amountMinor,
    direction:
      line.direction === LedgerDirection.DEBIT
        ? LedgerDirection.CREDIT
        : LedgerDirection.DEBIT,
  }));
}
