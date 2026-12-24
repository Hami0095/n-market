# Payments architecture

The whole money path, end to end, and where each guarantee lives.

Start here. The other documents in this folder go deeper on one part each:
[LEDGER_DESIGN.md](LEDGER_DESIGN.md), [COMMISSION.md](COMMISSION.md),
[FULFILMENT.md](FULFILMENT.md), [INVOICING.md](INVOICING.md),
[SETTLEMENT_FLOW.md](SETTLEMENT_FLOW.md),
[PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md),
[WEBHOOKS.md](WEBHOOKS.md), [SECURITY.md](SECURITY.md),
[REGULATORY_CONSTRAINTS.md](REGULATORY_CONSTRAINTS.md),
[IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## The one-paragraph version

A buyer pays the courier in cash. The platform never touches that money, so the
platform's PKR 1 per item and its delivery fee are a **debt the seller owes**,
recognised the moment the seller confirms delivery. A weekly run states that
debt on an invoice. The seller pays it by bank transfer, cash or wallet, and a
member of staff confirms the money arrived — which is the only thing that
reduces what they owe. A double-entry ledger is the source of truth for all of
it, and every balance is derived from immutable postings rather than stored in
a field somebody can edit.

## The path

```
order placed
  └─ commission snapshotted onto each order item (PKR 1/item, capped at goods)
     nothing posted: an undelivered order has earned the platform nothing

seller marks delivered
  └─ DEBIT  SELLER_RECEIVABLE   platform fee
     CREDIT COMMISSION_REVENUE  commission
     CREDIT DELIVERY_REVENUE    delivery
     key: commission:earned:<sellerOrderId>

weekly settlement run
  └─ invoice drafted from those postings, then issued
     posts nothing — the charge already happened

seller transfers money, staff confirm it
  └─ DEBIT  PLATFORM_CASH       amount
     CREDIT SELLER_RECEIVABLE   amount
     key: settlement:payment:<paymentId>

(not reached today) platform owes a seller
  └─ instruct: DEBIT payable  / CREDIT clearing
     provider confirms: DEBIT clearing / CREDIT cash
```

## Modules

| Module        | Holds                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| `ledger`      | Chart of accounts, posting, balances. **No controller** — the ledger is not reachable from the network |
| `commissions` | The rate, the cap, and the delivery posting                                                            |
| `fulfilment`  | The stage ladder; posts commission atomically with the delivery                                        |
| `billing`     | Profiles, invoices, payments, payouts, credit, settlement, events, consent, notifications, scheduler   |
| `payments`    | Provider boundary and market routing                                                                   |
| `orders`      | Placement; asks billing whether a seller may trade                                                     |

Module internals stay private. Billing exposes application services, and
`orders` reaches it through `SellerTradingStatusService` rather than touching
its tables.

## Where each guarantee lives

The pattern throughout: **the database enforces, the service explains.** A
service-level guard is one stray `update` from being gone and a migration
bypasses it entirely, so every rule that protects money is a constraint or a
trigger, and the TypeScript check exists so a caller gets a sentence instead of
a Postgres error code.

| Guarantee                                 | Where                                       |
| ----------------------------------------- | ------------------------------------------- |
| Debits = credits                          | Deferred constraint trigger per transaction |
| Postings immutable                        | `BEFORE UPDATE OR DELETE` trigger           |
| Entry amounts positive                    | CHECK; direction carries the sign           |
| One posting per idempotency key           | Unique index                                |
| A posting appears on one invoice          | Unique `ledgerTransactionId`                |
| Issued invoice not restated               | Trigger                                     |
| Issued invoice's lines frozen             | Trigger                                     |
| Total = subtotal + carried                | CHECK                                       |
| One invoice a store a week                | Unique index                                |
| Confirmed payment has a posting           | CHECK                                       |
| Confirmed payment not restated            | Trigger                                     |
| Payment not over-allocated                | Deferred constraint trigger                 |
| Invoice not over-settled                  | Deferred constraint trigger                 |
| **Paid payout has provider confirmation** | CHECK                                       |
| One settlement run a week                 | Unique index                                |
| Consent not restated                      | Trigger                                     |
| Billing events append-only                | Trigger                                     |
| No card number can be stored              | `VARCHAR(4)` + digits-only CHECK            |

## Design decisions worth knowing

**Integer minor units everywhere.** PKR 1 = 100 paisa, stored as `BigInt`.
`Decimal(12,2)` remains on orders and payments from before the ledger;
`minor-units.ts` is the only crossing. No float ever touches a financial
figure.

**Balances are derived, never stored.** There is no wallet field. A balance is
the sum of an account's entries, which cannot drift from the postings because
it _is_ the postings.

**Snapshots, not lookups.** The commission rate is copied onto every order item
at placement. Changing the rate never restates a sale that already happened.

**Corrections are new facts.** A return reverses the commission posting; a
bounced transfer reverses the payment posting; a wrong invoice is voided and
reissued. Nothing is edited and nothing is deleted.

**COD money is never platform cash.** `PLATFORM_CASH` is credited only when the
platform actually holds money. Recording COD as platform cash would overstate
its assets by the marketplace's entire turnover.

**Receivables and payables are never netted.** Separate accounts, kept gross.
Set-off is a contractual right, not an arithmetic convenience.

## What is deliberately not automatic

- **No scheduler by default.** `BILLING_SCHEDULER_ENABLED` must be exactly
  `true`. A job that bills every seller must not start because somebody ran the
  API on a laptop.
- **No credit enforcement by default.** `BILLING_CREDIT_ENFORCEMENT=off`.
  Whether to stop an over-limit shop trading is commercial.
- **No seller writes.** A seller cannot issue their own statement or confirm
  their own payment. Both are admin-only, and the confirmer comes from the
  token.
- **No payouts.** No provider is approved; creating one is refused rather than
  queued.
