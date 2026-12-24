import { LedgerAccountKind, LedgerDirection } from "@prisma/client";
import {
  LEDGER_ACCOUNTS,
  LEDGER_ACCOUNT_CODES,
  normalDirectionFor,
} from "./chart-of-accounts";

describe("chart of accounts", () => {
  it("gives every account the normal direction its kind implies", () => {
    for (const code of LEDGER_ACCOUNT_CODES) {
      const account = LEDGER_ACCOUNTS[code];
      expect(account.normal).toBe(normalDirectionFor(account.kind));
    }
  });

  it("keeps the seller's receivable and payable as separate accounts", () => {
    // They must never collapse into one net figure: offsetting what a seller
    // owes against what they are owed needs a contractual right of set-off.
    expect(LEDGER_ACCOUNTS.SELLER_RECEIVABLE.kind).toBe(
      LedgerAccountKind.ASSET,
    );
    expect(LEDGER_ACCOUNTS.SELLER_PAYABLE.kind).toBe(
      LedgerAccountKind.LIABILITY,
    );
    expect(LEDGER_ACCOUNTS.SELLER_RECEIVABLE.normal).toBe(
      LedgerDirection.DEBIT,
    );
    expect(LEDGER_ACCOUNTS.SELLER_PAYABLE.normal).toBe(LedgerDirection.CREDIT);
  });

  it("scopes platform cash to the platform and receivables to a seller", () => {
    expect(LEDGER_ACCOUNTS.PLATFORM_CASH.scope).toBe("PLATFORM");
    expect(LEDGER_ACCOUNTS.SELLER_RECEIVABLE.scope).toBe("SELLER");
  });

  it("explains why each account exists", () => {
    for (const code of LEDGER_ACCOUNT_CODES)
      expect(LEDGER_ACCOUNTS[code].purpose.length).toBeGreaterThan(40);
  });

  it("cannot be mutated at runtime", () => {
    expect(Object.isFrozen(LEDGER_ACCOUNTS)).toBe(true);
  });
});
