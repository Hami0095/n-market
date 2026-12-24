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

**Phase 2 — commission engine.** Same branch.

- `docs/payments/COMMISSION.md` — the rate, the cap, the trigger, the posting.
- Migration `20261224160000_order_item_commission_snapshot` — `order_items`
  gains `sellerOrderId` and `commissionPerUnitMinor`, both additive.
- `apps/api/src/modules/commissions/` — `commission-policy.ts` (pure) and
  `CommissionsService`, which computes a seller order's fee from snapshots and
  posts it.
- `apps/api/src/modules/fulfilment/fulfilment.service.ts` — the delivery and
  return transitions, each atomic with its ledger posting.
- `seller-split.ts` now charges a flat fee per item, capped at the seller's
  goods, in place of basis points.
- 69 further tests.

**Phase 2a — the seller orders API.** Same branch.

- `docs/payments/FULFILMENT.md` — the stage ladder, the API, the authorisation
  model, and the two defects running it end to end exposed.
- Migration `20261224180000_seller_order_completed_at` — one nullable column,
  so "delivered" and "closed" can be told apart.
- `apps/api/src/modules/fulfilment/` — `seller-order-stage.ts` (pure),
  `SellerOrdersService` (the seller's view of their own orders) and
  `SellerOrdersController` (`GET`/`GET :reference`/`PATCH :reference/status`).
- `StoreAccessService.resolveOwn`, for endpoints that offer no delegated path.
- `sellerOrderStatusChangeSchema` in `@marketplace/validation/commerce`.
- 83 further tests, plus one end-to-end run against the live API and database:
  an order placed, taken through all five transitions, refused when skipped and
  when repeated, and a real `COMMISSION_EARNED` posting of PKR 3 commission and
  PKR 200 delivery against a PKR 203 platform fee. Test data removed afterwards.

**Phase 3 — seller billing profiles and invoices.** Same branch.

- `docs/payments/INVOICING.md` — why an invoice states rather than charges, the
  billing period, the three statuses, and what the database enforces.
- Migrations `20261224200000_seller_billing` and
  `20261224201000_fix_invoice_line_message` — `seller_billing_profiles`,
  `seller_invoices`, `seller_invoice_lines`, with restatement of an issued
  invoice, change to its lines, a total that is not its parts, a zero line, a
  backwards period and two invoices for one week all refused in the database.
- `apps/api/src/modules/billing/` — `billing-period.ts` (pure, UTC, half-open),
  `SellerBillingService`, `SellerInvoicesService`, a read-only
  `SellerBillingController` and `BillingModule`.
- Every invoice line points at the ledger transaction it states, through a
  unique column, so a posting appears on at most one invoice ever. That is what
  makes re-drafting repeatable.
- 70 further tests: 59 unit, 11 integration against PostgreSQL.

## Not started

| Phase | Work                                                                                                                                | Blocked on                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 4     | Weekly settlement runs, `SellerPayment` and its allocations, credit-limit enforcement, and the job that drafts and issues each week | Nothing — this is next                    |
| 5     | Seller payouts, with a provider confirmation step                                                                                   | No provider is approved for this corridor |
| 6     | Online collection, saved payment methods, billing consent                                                                           | Same                                      |
| 7     | Reconciliation and billing notifications                                                                                            | Phases 4–6                                |
| 8     | Seller-facing billing UI                                                                                                            | Phase 4                                   |

## Decisions still open

1. **Returns have no route.** `FulfilmentService.recordReturn` reverses the fee
   correctly and is tested, but nothing can call it: a seller should not unwind
   a bill they are the one paying, so it needs a support or admin surface that
   does not exist yet.

2. **A delegated admin cannot touch orders.** `onBehalfOf` is refused on the
   seller orders endpoints, because confirming a delivery creates a charge
   against the seller. Allowing it needs its own `DelegatedPermission` value
   and its own audit trail.

3. **The buyer-facing order mapper rounds money to whole rupees.**
   `orders.service.ts` renders `Math.round(amount)`; the seller view is exact
   to the paisa. Pre-existing, and changing it changes what the marketplace
   renders, so it was left alone.

4. **The delivery fee.** The platform currently keeps all of it
   (`platformFee = commission + deliveryShare`). The brief does not say. It is
   posted to its own revenue account so it can be split later without
   restating anything.

5. **The two existing orders.** They predate the ledger. Whether they are
   billable at all is a business decision, not a migration detail, so no
   backfill has been written.

6. **The three dead tables.** `SellerLedger`, `Commission` and `Settlement`
   hold no rows and are referenced by no code. They are superseded by the
   ledger and should be dropped, but in their own reviewable migration rather
   than inside this one.

7. **`SellerOrder` has no foreign key to `Store`.** Ledger accounts carry a
   bare `storeId` to match. Adding the relation would be an improvement and is
   not urgent.

8. **No payment provider is approved for the PK corridor.** Until one is,
   online collection and payouts cannot be built, only designed. See
   `docs/architecture/integration-architecture.md`.
