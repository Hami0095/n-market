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

**Phase 4 — settlement, seller payments and credit standing.** Same branch.

- `docs/payments/SETTLEMENT_FLOW.md` — the rule a payment has to clear before
  it counts, allocation, the weekly run, and what deliberately is not built.
- Migrations `20261224220000_seller_settlement` and
  `20261224221000_fix_allocation_ambiguity` — `seller_payments`,
  `seller_payment_allocations` and a real `settlements` table, replacing the
  scaffold's empty placeholder. A confirmed payment with no posting behind it,
  one spread further than it goes, an invoice paid beyond its own charge, a
  restated confirmed payment, a changed allocation and two runs for one week
  are all refused in the database.
- `apps/api/src/modules/billing/` — `credit-standing.ts` (pure),
  `SellerPaymentsService`, `SellerCreditService`, `SettlementRunService`, and
  two more read-only routes.
- `SELLER_DEBT_WRITE_OFF` added to the chart of accounts, so forgiving a debt
  clears the receivable against an expense rather than pretending to be cash.
- **Fixed a Phase 3 defect**: `carriedForwardMinor` summed earlier invoices'
  totals, and a total already contains what it carried, so dues compounded —
  three weeks of PKR 203 read as PKR 1,218 owed instead of PKR 609. Now summed
  from each invoice's own charge less what has been paid against it.
- The empty `SettlementsModule` placeholder was removed; the work it named
  lives in `BillingModule`.
- 102 further tests: 76 unit, 26 integration against PostgreSQL.

**Phases 5–7 — payouts, consent, reconciliation and notifications.** Same
branch. Completed in one pass.

- `docs/payments/ARCHITECTURE.md` (start here), `PROVIDER_INTEGRATION.md`,
  `WEBHOOKS.md`, `SECURITY.md` and `REGULATORY_CONSTRAINTS.md`.
- Migration `20261224230000_payouts_consent_events` — `seller_payouts`,
  `saved_payment_methods`, `billing_consents`, `billing_events`. A payout
  marked PAID without a provider reference, a confirmation time and a posting
  behind it is refused by the database, as is a restated paid payout, an edited
  consent record, a deleted billing event, and a card number in `last4`.
- `SellerPayoutsService` — create, instruct, reconcile, fail. Instructing moves
  the amount into settlement clearing and **does not** mark the seller paid;
  the only path to PAID runs through asking the provider. There is no
  `markPaid` method for anybody to call by mistake.
- `ReconciliationService` — compares the ledger's receivable against what the
  invoices say, per store and across the book. Reports only; it never adjusts,
  because a job that corrected the books to agree with itself would hide the
  fault it exists to find.
- `BillingEventsService` — the audit trail and the notification queue in one
  append-only table. Recording an event can never fail the operation it
  describes.
- `BillingConsentService` — version-aware. An agreement to last year's fee
  schedule is not an agreement to this year's.
- `BillingNotificationsService` — composes plain-words messages from events.
  No transport is wired in, and it does not claim to have delivered anything.
- `BillingSchedulerService` — weekly settlement, notification dispatch and a
  nightly reconciliation check. Off unless `BILLING_SCHEDULER_ENABLED=true`.
- `AdminBillingController` — the write side that had no routes: terms, draft,
  issue, void, record, confirm, reject, reverse, run, reconcile, history.
  `Role.ADMIN`, and the confirmer comes from the token.
- `SellerTradingStatusService` — the credit limit, enforced at order placement
  when `BILLING_CREDIT_ENFORCEMENT=block`. A blocked basket never tells the
  buyer what the shop owes.
- Three more read-only seller routes: payouts, consents and history.
- 85 further tests: 65 unit, 20 integration against PostgreSQL.

## Not started

| Phase | Work                     | Blocked on                     |
| ----- | ------------------------ | ------------------------------ |
| 8     | Seller-facing billing UI | Nothing — the read API is live |

## Decisions still open

1. **Credit enforcement is built but switched off.**
   `BILLING_CREDIT_ENFORCEMENT` defaults to `off`, so an over-limit seller
   still trades. Set it to `block` to stop them or `warn` to log it. Somebody
   commercial has to choose; the code no longer blocks that choice.

2. **The scheduler is built but switched off.** `BILLING_SCHEDULER_ENABLED`
   must be exactly `true`, and only on one instance. A job that bills every
   seller must not start because somebody ran the API on a laptop.

3. **No notification transport.** `BillingNotificationsService` composes the
   messages and marks the events notified; nothing sends them. One call inside
   `send` once a mail provider is configured. It does not pretend to have
   delivered anything.

4. **Returns have no route.** `FulfilmentService.recordReturn` reverses the fee
   correctly and is tested, but nothing can call it: a seller should not unwind
   a bill they are the one paying, so it needs a support or admin surface that
   does not exist yet.

5. **A delegated admin cannot touch orders.** `onBehalfOf` is refused on the
   seller orders endpoints, because confirming a delivery creates a charge
   against the seller. Allowing it needs its own `DelegatedPermission` value
   and its own audit trail.

6. **The buyer-facing order mapper rounds money to whole rupees.**
   `orders.service.ts` renders `Math.round(amount)`; the seller view is exact
   to the paisa. Pre-existing, and changing it changes what the marketplace
   renders, so it was left alone.

7. **The delivery fee.** The platform currently keeps all of it
   (`platformFee = commission + deliveryShare`). The brief does not say. It is
   posted to its own revenue account so it can be split later without
   restating anything.

8. **The two existing orders.** They predate the ledger. Whether they are
   billable at all is a business decision, not a migration detail, so no
   backfill has been written.

9. **Two dead tables left.** `SellerLedger` and `Commission` hold no rows and
   are referenced by no code; they are superseded by the ledger and should be
   dropped in their own reviewable migration. The third, `Settlement`, was
   replaced in Phase 4 rather than left: a real settlements table could not
   share the name with a placeholder.

10. **`SellerOrder` has no foreign key to `Store`.** Ledger accounts carry a
    bare `storeId` to match. Adding the relation would be an improvement and is
    not urgent.

11. **No payment provider is approved for the PK corridor.** Until one is,
    online collection and payouts cannot be built, only designed. See
    `docs/architecture/integration-architecture.md`.
