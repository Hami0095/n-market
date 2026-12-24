# Ledger design

The financial source of truth for seller billing and settlement. Read
`EXISTING_ARCHITECTURE.md` first; this document assumes it.

## 1. Why a ledger and not a balance

A seller's position could be a number on their row, updated as things happen.
It would be smaller, faster and wrong in a way that is very hard to recover
from: a balance column records a conclusion and throws away the reasoning. When
it disagrees with reality — a retried job that added twice, a crash between two
updates, a hand-edit — there is nothing to recompute it from and no way to tell
which of the two numbers is the lie.

So: there is **no balance column anywhere** in this design. Not on the account,
not on the store, not on the seller profile. A balance is `SUM(debits) -
SUM(credits)` over the entries, computed on read. There is nothing to drift
because there is nothing to drift _from_.

## 2. The three tables

```
ledger_accounts        one per (code, currency, scope)
ledger_transactions    one balanced financial event
ledger_entries         one side of one transaction
```

### `ledger_accounts`

| Column     | Notes                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------- |
| `code`     | from the chart of accounts, e.g. `SELLER_RECEIVABLE`                                                                  |
| `kind`     | `ASSET` / `LIABILITY` / `REVENUE` / `EXPENSE` / `EQUITY`                                                              |
| `normal`   | which side increases it; derived from `kind` and stored so a reader of the raw table does not need to know accounting |
| `currency` | three letters; accounts are never multi-currency                                                                      |
| `storeId`  | set for a seller-scoped account, null for a platform-wide one                                                         |

Uniqueness is two partial indexes, not one:

```sql
UNIQUE (code, currency, storeId) WHERE storeId IS NOT NULL
UNIQUE (code, currency)          WHERE storeId IS NULL
```

PostgreSQL treats nulls as distinct in a plain unique index, so a single index
over `(code, currency, storeId)` would happily accept two platform-wide
`COMMISSION_REVENUE` accounts and then split the platform's revenue silently
between them.

`storeId` is a bare id, not a foreign key, because `SellerOrder` already models
store ownership that way and Phase 1 does not change the order tables. This is
recorded as a known inconsistency in `EXISTING_ARCHITECTURE.md` §4.3.

### `ledger_transactions`

| Column           | Notes                                                     |
| ---------------- | --------------------------------------------------------- |
| `idempotencyKey` | unique; the caller's promise that this event is one event |
| `kind`           | e.g. `COMMISSION_EARNED`; free-form on purpose            |
| `occurredAt`     | when it happened in the business                          |
| `postedAt`       | when it was written                                       |
| `reversesId`     | unique; set on the reversing transaction                  |

`occurredAt` and `postedAt` are separate because they genuinely differ: a
delivery confirmed on Sunday night and processed by a job on Monday morning
belongs in Sunday's settlement period. Settlement cuts on `occurredAt`.

`kind` is not an enum. The ledger does not need to know the catalogue of
business events in order to stay balanced, and making it an enum would mean a
migration every time a new kind of event is recorded — a schema change in the
most dangerous table in the system, for no gain in correctness.

### `ledger_entries`

| Column        | Notes                                                |
| ------------- | ---------------------------------------------------- |
| `direction`   | `DEBIT` or `CREDIT`                                  |
| `amountMinor` | `BIGINT`, always positive; `CHECK (amountMinor > 0)` |

Direction carries the sign. A signed amount combined with a direction allows a
"negative credit", which reads as a debit to one query and a credit to another;
that is the single easiest way to make a ledger quietly disagree with itself.

## 3. What the database enforces

All of this is in the migration, not only in the service. A service-level guard
is bypassed by one future `prisma.ledgerEntry.update`, by a migration, or by a
single psql session — and the one time that happens is the one time it matters.

| Guarantee                                           | Mechanism                                                                           |
| --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Amounts are positive                                | `CHECK (amountMinor > 0)`                                                           |
| A transaction balances, with at least two sides     | `CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED` on insert, checked at commit |
| Posted rows are immutable                           | `BEFORE UPDATE OR DELETE` trigger raising `restrict_violation`                      |
| One currency per transaction, matching its accounts | `BEFORE INSERT` trigger comparing account and transaction currency                  |
| An event posts once                                 | `UNIQUE (idempotencyKey)`                                                           |
| A transaction is reversed once                      | `UNIQUE (reversesId)`                                                               |
| A transaction cannot reverse itself                 | `CHECK (reversesId <> id)`                                                          |

The balance check has to be **deferred**. A transaction is only balanced once
all of its entries exist, so a per-row check would trip on the intermediate
state of any multi-row insert. Deferring it to commit means a half-written
transaction cannot be committed, which is the actual requirement.

`apps/api/src/modules/ledger/ledger.integration.spec.ts` proves each of these by
running raw SQL that bypasses the service, the way a mistake or an attack
would.

## 4. The chart of accounts

Six accounts. Each exists because a posting this marketplace actually makes
needs it.

| Code                         | Kind      | Scope    | What it records                               |
| ---------------------------- | --------- | -------- | --------------------------------------------- |
| `SELLER_RECEIVABLE`          | asset     | seller   | what this seller owes the platform            |
| `SELLER_PAYABLE`             | liability | seller   | what the platform owes this seller            |
| `PLATFORM_CASH`              | asset     | platform | money the platform actually holds             |
| `COMMISSION_REVENUE`         | revenue   | platform | commission the platform has earned            |
| `DELIVERY_REVENUE`           | revenue   | platform | the delivery fee charged to the buyer         |
| `SELLER_SETTLEMENT_CLEARING` | liability | seller   | a settlement instructed but not yet confirmed |

### 4.1 Cash on delivery is not platform cash

Under COD the courier hands the buyer's money to the seller. The platform never
touches it. `PLATFORM_CASH` therefore stays at zero across every COD order, and
the only thing that moves is what the seller owes:

```
On confirmed delivery of a seller order:
  DEBIT   SELLER_RECEIVABLE (store)        platformFee
  CREDIT  COMMISSION_REVENUE               commission
  CREDIT  DELIVERY_REVENUE                 deliveryShare
```

Those three figures come straight out of `splitAcrossSellers`, which already
guarantees `commission + deliveryShare === platformFee` and that the shares sum
exactly to the order. The ledger posts that arithmetic; it does not redo it.

Nothing is posted when an order is _placed_. Commission is earned on successful
delivery, and an undelivered order has earned the platform nothing. Recording it
at placement would mean recognising revenue that may never exist and then
reversing it, which puts noise in the book for no benefit.

### 4.2 Receivable and payable are never netted

They are two accounts and they stay two accounts. Offsetting what a seller owes
against what they are owed is a right of set-off, and a right of set-off comes
from a contract and from the law that governs it — not from a convenience in
the data model. Both gross balances are maintained independently. If netting is
later permitted, it is posted as an explicit transaction between the two
accounts, which leaves a record of the decision; it is never an implicit
subtraction at read time.

### 4.3 A payout is not confirmed by being sent

`SELLER_SETTLEMENT_CLEARING` exists so that an instructed-but-unconfirmed
settlement has somewhere to sit. A seller's payable is only reduced once the
paying provider confirms. Until then:

```
Instructed:  DEBIT  SELLER_PAYABLE            CREDIT SELLER_SETTLEMENT_CLEARING
Confirmed:   DEBIT  SELLER_SETTLEMENT_CLEARING CREDIT PLATFORM_CASH
Failed:      reverse the instruction
```

This is designed, not yet implemented — see §7.

## 5. The posting API

`LedgerService` is the only thing in the codebase permitted to write a ledger
row, and `LedgerModule` registers no controller: there is no route through
which a frontend request can post an entry.

```ts
post(request: PostingRequest): Promise<PostedTransaction>
reverse({ transactionId, idempotencyKey, reason }): Promise<PostedTransaction>
balance(accountId, asOf?): Promise<AccountBalance>
trialBalance(currency): Promise<{ balanced, debitsMinor, creditsMinor }>
ensureAccount({ code, currency, storeId? }): Promise<LedgerAccount>
```

**Idempotency returns, it does not raise.** Replaying a key gives back the
transaction already written. A retried webhook, a retried job and a
double-clicked button are the same event, and a caller should be able to treat
them that way without a special case. The same holds when two callers race: the
loser re-reads the winner's row rather than reporting a conflict nobody can act
on.

**Corrections are reversals.** `reverse` posts a new transaction with the same
accounts and amounts on the opposite sides. The original stays in the book, so
an auditor sees both the mistake and the fix — which is the part they most need
to see. Editing the original would destroy exactly that.

**`trialBalance` is a cheap proof that the book is sound.** Total debits must
equal total credits across every account in a currency. If it ever fails, a
posting reached the database by a route that bypassed `post`.

## 6. Minor units, and the boundary

The ledger stores `BIGINT` minor units (PKR 1 = 100 paisa). Orders and payments
keep `Decimal(12,2)`. `minor-units.ts` is the only crossing, and amounts are
converted at the edge rather than mixed arithmetically.

Rewriting the order tables to `BIGINT` was considered and rejected: PostgreSQL
`NUMERIC` is exact, not binary floating point, so the existing columns are not
_wrong_ — and a destructive migration across live order history buys nothing.
What is forbidden is float arithmetic, and there is none in either path.

One practical consequence: Jest serialises a failed assertion with
`JSON.stringify`, which throws on a bigint. The ledger specs compare amounts as
strings so that a failure reports the comparison rather than
`Do not know how to serialize a BigInt`.

## 7. What is not here yet

Phase 1 is the posting foundation. It is wired into the application but nothing
calls it yet. Deliberately absent:

- the delivery hook that posts `COMMISSION_EARNED`
- commission computed per item (the brief's PKR 1 per item), and its snapshot
- invoices, settlement runs and the weekly cycle
- online collection, payouts and any provider
- grace periods, credit limits and dues carried forward
- any frontend

See `IMPLEMENTATION_STATUS.md`.
