import { LedgerAccountKind, LedgerDirection } from "@prisma/client";

/**
 * The chart of accounts.
 *
 * Deliberately small. Every account here exists because a posting this
 * marketplace actually makes needs it; none is reserved for a flow that has
 * not been built.
 *
 * Two scopes. A `SELLER` account exists once per store per currency and
 * records that store's position with the platform. A `PLATFORM` account
 * exists once per currency.
 */
export const LEDGER_ACCOUNT_SCOPE = {
  PLATFORM: "PLATFORM",
  SELLER: "SELLER",
} as const;

export type LedgerAccountScope =
  (typeof LEDGER_ACCOUNT_SCOPE)[keyof typeof LEDGER_ACCOUNT_SCOPE];

export type LedgerAccountDefinition = {
  code: string;
  kind: LedgerAccountKind;
  normal: LedgerDirection;
  scope: LedgerAccountScope;
  name: string;
  /** Why this account exists, for whoever reads the raw table. */
  purpose: string;
};

const definitions = [
  {
    code: "SELLER_RECEIVABLE",
    kind: LedgerAccountKind.ASSET,
    normal: LedgerDirection.DEBIT,
    scope: LEDGER_ACCOUNT_SCOPE.SELLER,
    name: "Receivable from seller",
    purpose:
      "What this seller owes the platform. Under cash on delivery the courier " +
      "hands the buyer's money to the seller, so the platform's commission and " +
      "its delivery fee are a debt the seller owes, not cash the platform holds.",
  },
  {
    code: "SELLER_PAYABLE",
    kind: LedgerAccountKind.LIABILITY,
    normal: LedgerDirection.CREDIT,
    scope: LEDGER_ACCOUNT_SCOPE.SELLER,
    name: "Payable to seller",
    purpose:
      "What the platform owes this seller, once the platform collects a buyer's " +
      "money itself. Kept gross and entirely separate from SELLER_RECEIVABLE: " +
      "the two are never automatically offset, because netting a receivable " +
      "against a payable needs a contractual right of set-off this platform " +
      "does not yet have.",
  },
  {
    code: "PLATFORM_CASH",
    kind: LedgerAccountKind.ASSET,
    normal: LedgerDirection.DEBIT,
    scope: LEDGER_ACCOUNT_SCOPE.PLATFORM,
    name: "Platform cash",
    purpose:
      "Money the platform actually holds. Cash on delivery never touches this " +
      "account: the platform never handles that money.",
  },
  {
    code: "COMMISSION_REVENUE",
    kind: LedgerAccountKind.REVENUE,
    normal: LedgerDirection.CREDIT,
    scope: LEDGER_ACCOUNT_SCOPE.PLATFORM,
    name: "Commission revenue",
    purpose:
      "Commission the platform has earned. Credited when delivery succeeds, " +
      "not when an order is placed, because an undelivered order has earned " +
      "the platform nothing.",
  },
  {
    code: "DELIVERY_REVENUE",
    kind: LedgerAccountKind.REVENUE,
    normal: LedgerDirection.CREDIT,
    scope: LEDGER_ACCOUNT_SCOPE.PLATFORM,
    name: "Delivery revenue",
    purpose:
      "The delivery fee the platform charges the buyer. Separate from " +
      "commission so the two can be reported, and later split, independently.",
  },
  {
    code: "SELLER_SETTLEMENT_CLEARING",
    kind: LedgerAccountKind.LIABILITY,
    normal: LedgerDirection.CREDIT,
    scope: LEDGER_ACCOUNT_SCOPE.SELLER,
    name: "Settlement clearing",
    purpose:
      "Holds a settlement that has been instructed but not yet confirmed by " +
      "the paying provider. A seller is marked paid only when the provider " +
      "confirms, so the amount sits here in between rather than being removed " +
      "from what the platform owes.",
  },
  {
    code: "SELLER_DEBT_WRITE_OFF",
    kind: LedgerAccountKind.EXPENSE,
    normal: LedgerDirection.DEBIT,
    scope: LEDGER_ACCOUNT_SCOPE.PLATFORM,
    name: "Seller debt written off",
    purpose:
      "A seller debt the platform has given up on. Clears the receivable " +
      "against an expense rather than against cash, because the platform never " +
      "received the money and a write-off recorded as a receipt would overstate " +
      "what it holds.",
  },
] as const satisfies readonly LedgerAccountDefinition[];

export type LedgerAccountCode = (typeof definitions)[number]["code"];

export const LEDGER_ACCOUNTS: Readonly<
  Record<LedgerAccountCode, LedgerAccountDefinition>
> = Object.freeze(
  Object.fromEntries(definitions.map((d) => [d.code, d])) as Record<
    LedgerAccountCode,
    LedgerAccountDefinition
  >,
);

export const LEDGER_ACCOUNT_CODES = definitions.map(
  (d) => d.code,
) as LedgerAccountCode[];

/**
 * The direction that increases an account of this kind.
 *
 * Assets and expenses grow on the debit side; liabilities, revenue and equity
 * grow on the credit side. Stated once here so a new account cannot be given
 * a normal balance that contradicts its kind.
 */
export function normalDirectionFor(kind: LedgerAccountKind): LedgerDirection {
  switch (kind) {
    case LedgerAccountKind.ASSET:
    case LedgerAccountKind.EXPENSE:
      return LedgerDirection.DEBIT;
    case LedgerAccountKind.LIABILITY:
    case LedgerAccountKind.REVENUE:
    case LedgerAccountKind.EQUITY:
      return LedgerDirection.CREDIT;
  }
}
