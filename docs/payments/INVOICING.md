# Seller invoicing

How a seller is told what they owe, and why an invoice posts nothing.

Related: [LEDGER_DESIGN.md](LEDGER_DESIGN.md), [COMMISSION.md](COMMISSION.md),
[FULFILMENT.md](FULFILMENT.md), [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## An invoice states; it does not charge

The receivable is recognised the moment a seller marks an order delivered. That
posting is the charge:

```
DEBIT  SELLER_RECEIVABLE   platform fee
CREDIT COMMISSION_REVENUE  commission
CREDIT DELIVERY_REVENUE    delivery
```

An invoice is a weekly statement of those postings. It posts nothing of its own.
Posting again would charge the seller twice for the same delivery, and the
ledger — not the invoice — is the financial source of truth.

Every line therefore points at the posting it states, through
`seller_invoice_lines.ledgerTransactionId`. That column is **unique**, so a
posting can appear on at most one invoice ever. That single index is what makes
re-drafting safe: a posting already stated somewhere cannot be picked up again.

## The billing period

Half-open, `[start, end)`, so weeks tile with no gap and no overlap. UTC
throughout, because a period boundary that moves with a timezone would put the
same delivery in two weeks or neither.

The week starts on `SellerBillingProfile.settlementWeekday` (ISO 1–7, Monday by
default). `lastCompleteWeek(now, weekday)` is the default period:
`billing-period.ts` is pure and has no database in it, so the arithmetic is
tested on its own.

**A period that has not finished cannot be billed.** A delivery an hour later
would have nowhere to go, and a statement that is still changing is not a
statement.

## Drafting, issuing, voiding

| Status | What it means                      | What can change                       |
| ------ | ---------------------------------- | ------------------------------------- |
| DRAFT  | Being assembled; not shown as owed | everything                            |
| ISSUED | The seller has been told           | status, settlement dates, void reason |
| VOID   | Withdrawn, with a reason           | nothing                               |

`draft()` finds or creates the invoice for `(storeId, periodStart, periodEnd)`,
**deletes and rebuilds** its lines, and recomputes the totals. It is repeatable:
running it twice gives the same invoice with the same lines, not two invoices or
doubled lines. An invoice that is already ISSUED comes back untouched; a VOID one
is refused rather than resurrected.

`issue()` checks that the lines add up to `subtotalMinor` before anything else —
a statement whose own detail contradicts its total is the one thing a seller will
notice and cannot be argued out of — then sets `issuedAt` and derives `dueAt`
from `gracePeriodDays`.

`void()` requires a reason and keeps the row. A seller sent a statement must be
able to find it and see that it was withdrawn, rather than find nothing.
Financial history is never deleted.

## Carried-forward dues

Unpaid dues are carried, not written off. `carriedForwardMinor` is the sum of
each **earlier issued invoice's own charge** (`subtotalMinor`), less what
confirmed payments have allocated to it, and the table enforces

```sql
CHECK ("totalMinor" = "subtotalMinor" + "carriedForwardMinor")
```

so the arithmetic a seller checks first cannot drift.

Deliberately not the sum of earlier `totalMinor`. A total already contains what
_it_ carried, so adding totals compounds: three weeks of PKR 203 would read as
PKR 1,218 owed instead of PKR 609. The own charge is the debt; the total is the
running statement of it. Phase 3 got this wrong and Phase 4 fixed it — see
[SETTLEMENT_FLOW.md](SETTLEMENT_FLOW.md).

## What the database enforces

Service guards are bypassed by one stray `update`, by the next migration, or by a
single psql session, so the guarantees that matter live in the tables.
`seller-invoices.integration.spec.ts` proves each of these against real
PostgreSQL by going around the service on purpose.

- `seller_invoices_no_restatement` — an ISSUED invoice's money, period and
  currency cannot change. Voiding stays open, because that is the sanctioned
  correction.
- `seller_invoice_lines_frozen_once_issued` — the lines of an ISSUED invoice
  cannot be inserted, updated or deleted. (This is why an invoice is always
  built as a draft and then issued, never created issued with its lines.)
- `seller_invoices_total_adds_up`, `seller_invoices_period_ordered`,
  `seller_invoices_issued_has_date`, `seller_invoices_void_has_reason`.
- `seller_invoice_lines_amount_not_zero` — a line worth nothing is noise.
- `@@unique([storeId, periodStart, periodEnd])` — one invoice a store a week.
- `seller_invoice_lines_ledgerTransactionId_fkey` is `ON DELETE RESTRICT`: the
  posting a line points at cannot be deleted out from under the seller's
  evidence.

## Reversals

A return reverses the commission posting rather than erasing it. On an invoice
that reads as a **negative line**, prefixed `Reversed:`. A period can therefore
come to less than nothing, and that is correct: the seller is owed money back.
Nothing is deleted, on either side.

## Surface

`GET /v1/seller/billing/profile`, `GET /v1/seller/billing/invoices`,
`GET /v1/seller/billing/invoices/:number` — SELLER role, **read-only**, no
`onBehalfOf`.

Minor units are rendered as strings, because a bigint does not survive
`JSON.stringify`, and because a paisa figure quietly turned into a float is the
kind of bug nobody finds until a seller does.

There is **no route** that drafts, issues or voids an invoice, and none that
sets billing terms. A seller must not be able to set their own commercial terms
or mark their own statement; drafting and issuing belong to a scheduled job that
Phase 4 adds.
