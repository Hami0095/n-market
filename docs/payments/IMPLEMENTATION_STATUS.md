# Implementation status

Updated 2026-12-24.

## Done

**Phase 1 — ledger foundation.** Branch `feature/seller-ledger-settlement`.

- `docs/payments/EXISTING_ARCHITECTURE.md` — assessment of the codebase as it
  actually is, including the conflicts between it and the settlement brief.
- `docs/payments/LEDGER_DESIGN.md` — the schema and the reasoning behind it.
- Migration `20261224140000_ledger_foundation` — `ledger_accounts`,
  `ledger_transactions`, `ledger_entries`, with immutability, balance, currency
  and positivity enforced in the database.
- `apps/api/src/modules/ledger/` — chart of accounts, pure posting validation,
  `LedgerService`, `LedgerModule`.
- 47 tests: 36 unit, 11 integration against PostgreSQL.

## Not started

| Phase | Work                                                                                            | Blocked on                                     |
| ----- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 2     | Commission engine: per-item rate, snapshotted at order-item level, posted on confirmed delivery | A decision on the commission basis — see below |
| 3     | Seller billing profile, invoices and invoice lines                                              | Phase 2                                        |
| 4     | Weekly settlement runs, dues carried forward, grace period, credit limit                        | Phase 3                                        |
| 5     | Seller payouts, with a provider confirmation step                                               | No provider is approved for this corridor      |
| 6     | Online collection, saved payment methods, billing consent                                       | Same                                           |
| 7     | Reconciliation and billing notifications                                                        | Phases 4–6                                     |
| 8     | Seller-facing billing UI                                                                        | Phases 3–4                                     |

## Decisions still open

1. **Commission basis.** The code charges `PLATFORM_COMMISSION_BPS`, a
   percentage of goods. The brief locks it to **PKR 1 per item**. These are
   different numbers and the ledger does not care which, but the commission
   engine does, and whichever is chosen has to be snapshotted per order item so
   a later rate change cannot restate history. The current per-seller split
   snapshots a percentage into `Payment.platformFee`; moving to per-item means
   a new snapshot column on `OrderItem`.

2. **The delivery fee.** The platform currently keeps all of it
   (`platformFee = commission + deliveryShare`). The brief does not say. It is
   posted to its own revenue account so it can be split later without
   restating anything.

3. **The two existing orders.** They predate the ledger. Whether they are
   billable at all is a business decision, not a migration detail, so no
   backfill has been written.

4. **The three dead tables.** `SellerLedger`, `Commission` and `Settlement`
   hold no rows and are referenced by no code. They are superseded by the
   ledger and should be dropped, but in their own reviewable migration rather
   than inside this one.

5. **`SellerOrder` has no foreign key to `Store`.** Ledger accounts carry a
   bare `storeId` to match. Adding the relation would be an improvement and is
   not urgent.

6. **No payment provider is approved for the PK corridor.** Until one is,
   online collection and payouts cannot be built, only designed. See
   `docs/architecture/integration-architecture.md`.
