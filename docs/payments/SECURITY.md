# Payments security

What this system refuses to hold, refuses to trust, and refuses to let a
request assert.

Related: [REGULATORY_CONSTRAINTS.md](REGULATORY_CONSTRAINTS.md),
[PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md),
[SETTLEMENT_FLOW.md](SETTLEMENT_FLOW.md).

## What is never stored

- **No card number. No CVV. No expiry beyond a display month and year.**
- **No bank account number, no IBAN, no sort code, no routing number.**
- No provider API key in the database, and none in frontend code.

`saved_payment_methods` is the only table that references an instrument, and it
holds a provider token, a brand, and four digits. There is no column a card
number could go into:

```sql
"last4" VARCHAR(4)
CHECK ("last4" IS NULL OR "last4" ~ '^[0-9]{4}$')
```

Four characters wide **and** digits-only. A column that could hold sixteen
digits would one day hold sixteen digits, whatever the code around it intended,
so the width is the guarantee and the CHECK is the explanation. Proven by
`payouts.integration.spec.ts`.

`seller_payments.externalReference` is a bank or wallet _reference_ a seller
quotes for reconciliation — the string on their transfer receipt. It is not an
account identifier and nothing resolves it to one.

## What a request is never trusted to say

| Claim                             | Why it is refused                                                              |
| --------------------------------- | ------------------------------------------------------------------------------ |
| What the commission is            | Snapshotted onto the order item at placement, from server configuration        |
| What an order costs               | Priced server-side from the catalogue; `calcTotals` never sees a client figure |
| Which store an invoice belongs to | Checked against the payment's own store before any allocation                  |
| That a payment arrived            | Only an authenticated admin can confirm, and the posting is the confirmation   |
| That a payout was paid            | Only the provider, through `verifyPayoutStatus`                                |
| Who confirmed a payment           | Taken from the access token, never the request body                            |
| A seller id                       | `resolveOwn` derives the store from the session                                |

Two of those are worth stating plainly because they are the ones with money
behind them.

**A seller cannot mark their own payment confirmed.** There is no route that
does it at all; `POST /v1/admin/billing/payments/:id/confirm` is `Role.ADMIN`
and takes the confirmer from the token. A client that could name its own
confirmer could name anybody.

**A seller cannot be marked paid because a payout was accepted.** The database
refuses it:

```sql
CHECK (("status" = 'PAID' AND "confirmedAt" IS NOT NULL
        AND "providerReference" IS NOT NULL
        AND "paidTransactionId" IS NOT NULL)
       OR ("status" <> 'PAID'))
```

## Authorisation

- Seller routes: `AccessTokenGuard` + `RolesGuard` + `@Roles(Role.SELLER)`, and
  the store comes from `StoreAccessService.resolveOwn`.
- Admin routes: the same guards with `@Roles(Role.ADMIN)`.
- **`onBehalfOf` is refused on every billing route**, seller and admin alike. An
  assisting admin working inside a seller's shop should not also be able to
  forgive that seller's debt or confirm their payments; that is the difference
  between helping and acting as. Reaching billing through delegation would need
  its own `DelegatedPermission` value and its own audit trail, and has neither.

## What cannot be deleted or edited

Enforced by trigger, not by convention, because a service-level guard is one
stray `update` away from being gone and a migration bypasses it entirely.

| Record                            | Rule                                                       |
| --------------------------------- | ---------------------------------------------------------- |
| Ledger entries and transactions   | Immutable once posted; corrections are reversing postings  |
| An issued invoice                 | Money, period and currency fixed; void and reissue instead |
| An issued invoice's lines         | Cannot be inserted, updated or deleted                     |
| A confirmed payment               | Money, method, date and status fixed                       |
| A confirmed payment's allocations | Frozen                                                     |
| A paid payout                     | Money and provider reference fixed                         |
| A consent record                  | What was agreed and when cannot be restated                |
| A billing event                   | Append-only; only `notifiedAt` may change                  |

## Personal data

- `billing_consents.ipAddress` and `userAgent` are held for evidential value.
  They are **never returned in any response** and never shown to another
  seller. `GET /seller/billing/consents` omits them deliberately.
- `seller_payments.confirmedBy` is not returned to the seller. Which member of
  staff checked a transfer is internal, and naming them invites them to be
  chased directly.
- A seller's billing email is never written to a log. The notification service
  logs the store id and the subject, not the recipient.
- A buyer is **never** told what a shop owes. When credit enforcement blocks a
  basket, the message says the shop is not taking orders and nothing more — a
  shopper has no business being handed another business's financial position.

## Logging

Billing events hold a payload for the audit trail. Writing a token, a key or a
credential into one would put it in a table that cannot be edited and cannot be
deleted, which is the worst possible place for a secret. Payloads carry
references, amounts and reasons.

## Idempotency

Every financial operation is keyed, so a retried webhook, a retried job and a
double-clicked button are one event:

| Operation           | Key                                       |
| ------------------- | ----------------------------------------- |
| Commission earned   | `commission:earned:<sellerOrderId>`       |
| Commission reversed | `commission:returned:<sellerOrderId>`     |
| Payment received    | `settlement:payment:<paymentId>`          |
| Payment reversed    | `settlement:payment:reversed:<paymentId>` |
| Payout instructed   | `payout:instructed:<payoutId>`            |
| Payout paid         | `payout:paid:<payoutId>`                  |

`LedgerService.post` returns the existing transaction for a key it has already
seen. It does not raise, because the caller's correct response to a replay is
to carry on.
