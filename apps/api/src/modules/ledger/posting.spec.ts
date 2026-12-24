import { LedgerDirection } from "@prisma/client";
import {
  assertBalanced,
  reverseLines,
  sumSide,
  UnbalancedPostingError,
  type PostingLine,
} from "./posting";

/**
 * Jest reports a failed assertion by JSON-stringifying it back to its parent,
 * and that throws on a bigint, which turns any failing comparison into
 * "Do not know how to serialize a BigInt" with no sign of what went wrong.
 * Amounts are therefore compared as strings. The values under test are still
 * bigints; only the assertion is a string.
 */
const minor = (value: bigint | null | undefined): string => String(value);

const debit = (accountId: string, amountMinor: bigint): PostingLine => ({
  accountId,
  amountMinor,
  direction: LedgerDirection.DEBIT,
});

const credit = (accountId: string, amountMinor: bigint): PostingLine => ({
  accountId,
  amountMinor,
  direction: LedgerDirection.CREDIT,
});

describe("assertBalanced", () => {
  it("accepts a posting whose debits equal its credits", () => {
    expect(() =>
      assertBalanced([debit("receivable", 300n), credit("revenue", 300n)]),
    ).not.toThrow();
  });

  it("accepts one debit split across several credits", () => {
    expect(() =>
      assertBalanced([
        debit("receivable", 300n),
        credit("commission", 100n),
        credit("delivery", 200n),
      ]),
    ).not.toThrow();
  });

  it("refuses a posting that is off by a single minor unit", () => {
    expect(() =>
      assertBalanced([debit("receivable", 300n), credit("revenue", 299n)]),
    ).toThrow(UnbalancedPostingError);
  });

  it("names both sides when it refuses, so the gap is visible", () => {
    expect(() =>
      assertBalanced([debit("receivable", 300n), credit("revenue", 299n)]),
    ).toThrow("300 debited against 299 credited");
  });

  it("refuses a single-sided posting", () => {
    expect(() => assertBalanced([debit("receivable", 300n)])).toThrow(
      "needs at least two sides",
    );
  });

  it("refuses a posting with no entries at all", () => {
    expect(() => assertBalanced([])).toThrow(UnbalancedPostingError);
  });

  it("refuses debits with no credit against them, even when they cancel out", () => {
    // Two debits that happen to sum to zero against nothing is not a posting;
    // without this check a pair of offsetting debits would look balanced.
    expect(() => assertBalanced([debit("a", 300n), debit("b", 300n)])).toThrow(
      "needs both a debit and a credit side",
    );
  });

  it("refuses a zero amount", () => {
    expect(() => assertBalanced([debit("a", 0n), credit("b", 0n)])).toThrow(
      "amounts are positive",
    );
  });

  it("refuses a negative amount rather than letting it flip a direction", () => {
    expect(() =>
      assertBalanced([debit("a", -100n), credit("b", -100n)]),
    ).toThrow("amounts are positive");
  });

  it("balances amounts far beyond what a float could hold exactly", () => {
    // 2^53 + 1 paisa. A Number would round this and the posting would appear
    // to balance against a different figure.
    const huge = 9007199254740993n;
    expect(() =>
      assertBalanced([debit("a", huge), credit("b", huge)]),
    ).not.toThrow();
    expect(() =>
      assertBalanced([debit("a", huge), credit("b", huge - 1n)]),
    ).toThrow(UnbalancedPostingError);
  });
});

describe("sumSide", () => {
  it("adds only the requested side", () => {
    const lines = [debit("a", 100n), credit("b", 40n), credit("c", 60n)];
    expect(minor(sumSide(lines, LedgerDirection.DEBIT))).toBe("100");
    expect(minor(sumSide(lines, LedgerDirection.CREDIT))).toBe("100");
  });
});

describe("reverseLines", () => {
  it("flips every direction and keeps every amount", () => {
    expect(
      reverseLines([debit("receivable", 300n), credit("revenue", 300n)]),
    ).toEqual([credit("receivable", 300n), debit("revenue", 300n)]);
  });

  it("produces lines that are themselves balanced", () => {
    const original = [
      debit("receivable", 300n),
      credit("commission", 100n),
      credit("delivery", 200n),
    ];
    expect(() => assertBalanced(reverseLines(original))).not.toThrow();
  });

  it("nets to nothing when added back to the original", () => {
    const original = [debit("receivable", 300n), credit("revenue", 300n)];
    const both = [...original, ...reverseLines(original)];
    const net = (accountId: string) =>
      both
        .filter((l) => l.accountId === accountId)
        .reduce(
          (total, l) =>
            total +
            (l.direction === LedgerDirection.DEBIT
              ? l.amountMinor
              : -l.amountMinor),
          0n,
        );
    expect(minor(net("receivable"))).toBe("0");
    expect(minor(net("revenue"))).toBe("0");
  });
});
