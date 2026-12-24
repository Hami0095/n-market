# Settlement flow

How a week gets billed, and how a seller's payment reduces what they owe.

Related: [LEDGER_DESIGN.md](LEDGER_DESIGN.md), [COMMISSION.md](COMMISSION.md),
[INVOICING.md](INVOICING.md), [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## The shape of it

```
delivery confirmed        →  DEBIT  SELLER_RECEIVABLE   / CREDIT revenue
weekly run                →  invoice drafted and issued  (posts nothing)
seller says they paid     →  payment recorded, PENDING   (posts nothing)
somebody checks the money →  DEBIT  PLATFORM_CASH        / CREDIT SELLER_RECEIVABLE
```

Only the first and last lines touch the ledger. The two in between are
statements and claims, and neither is money.

## The rule this phase exists for

**A payment reduces what a seller owes only once somebody has confirmed the
money arrived.**

Recording a payment is a claim. Confirming it is the event. Until confirmation
the ledger is untouched and the seller still owes every paisa, because a
platform that credits sellers on the strength of a claim finds the shortfall
months later in a reconciliation nobody can unpick.

The database enforces this rather than the service: a `CONFIRMED` row with no
`ledgerTransactionId` is refused by a CHECK constraint. A guard that lives only
in TypeScript is one stray `update` from being gone, and what it would leave
behind is a seller credited in the interface and still owing in the books.

## Methods

Every method is manual and offline — cash, a bank transfer, a wallet transfer —
because **no provider is approved for collecting from sellers in this
corridor**. There is no card, no mandate and no stored instrument anywhere in
this module, and nothing in it holds a credential of any kind. The external
reference a seller gives is a bank or wallet reference for reconciliation,
never an account number.

`WRITE_OFF` is the platform forgiving a debt. It posts to
`SELLER_DEBT_WRITE_OFF`, an expense, **never to cash**: the platform did not
receive that money, and a write-off recorded as a receipt overstates what it
holds.

## Allocation

An allocation says how much of one payment settles one invoice. It is explicit
rather than implied by date order, so a seller paying a particular statement is
recorded as having paid _that_ statement.

Allocated against an invoice's **own charge** (`subtotalMinor`), never its
total. A total carries earlier weeks forward; allowing that part to be paid
here would settle the same debt twice and leave the books short. Two deferred
constraint triggers hold the sums:

- the allocations of one payment cannot exceed the payment, and
- the allocations against one invoice cannot exceed its own charge,
  counting every claim that has not been rejected.

A payment recorded without allocations is spread **oldest invoice first**: a
seller who pays without saying what for is paying down arrears, which is both
the common intent and the reading that clears the overdue amount soonest. An
overpayment is left unallocated rather than forced on to an invoice — a seller
who overpays has a credit, and inventing an allocation would make the books say
they paid a statement that does not exist.

## Carried forward, and a bug this phase fixed

`carriedForwardMinor` is now the sum of each earlier issued invoice's **own
charge**, less what confirmed payments have allocated to it.

Phase 3 summed `totalMinor` instead. Because a total already contains what _it_
carried, the figure compounded: three weeks of PKR 203 read as PKR 1,218 owed
instead of PKR 609. The own charge is the debt; the total is the running
statement of it. Covered now by a test that drafts a third week.

Unpaid dues are still carried, never written off — except by a `WRITE_OFF`
payment, which says so in the ledger.

## Credit standing

Reported by `credit-standing.ts`, which is pure and knows nothing about the
database.

| Standing     | When                              |
| ------------ | --------------------------------- |
| `SUSPENDED`  | The profile was suspended by hand |
| `OVER_LIMIT` | Owes more than the agreed limit   |
| `OVERDUE`    | Something is past its due date    |
| `GOOD`       | Neither                           |

A suspension outranks the arithmetic, because somebody decided it. Over-limit
is reported ahead of overdue: shown one line, a seller should be told the worse
of the two facts.

**A credit limit of zero means no limit has been agreed, not a limit of
nothing.** Every new seller's row starts at zero, and reading that the other
way would put the whole platform over its limit on the first delivery. A
platform that wants a seller to owe nothing suspends the profile, which says
so.

Nothing acts on a standing. `SellerCreditService` reports; it does not block.
Whether an over-limit seller may keep taking orders is a commercial decision,
and wiring it into checkout from here would make that decision quietly, in
code, on somebody's behalf. See the open decisions below.

## The weekly run

`SettlementRunService.runWeek()` drafts and issues one invoice per active
seller for a completed week, and records a `Settlement` row counting what it
produced. It posts nothing.

- **Not scheduled.** Nothing in this repository starts it on a timer. A job
  that bills every seller on the platform is an outward-facing action, and
  adding a scheduler would make it a silent one. It is a method, to be called
  by an operator or by a job runner somebody configures deliberately.
- **One run a week a currency**, by unique index. That index, not a flag in the
  job, is what stops a retry billing a week twice. A completed run is returned
  as the answer; a run left `RUNNING` by a killed process is resumed.
- **A seller who delivered nothing is not sent a statement.** The empty draft
  stays behind as the record that the week was looked at.
- **One seller failing does not stop the others.** A week abandoned halfway is
  harder to reason about than a week billed with a listed exception, so
  failures come back named and that store can be drafted again once the cause
  is fixed.
- `billedMinor` sums the period's own charges, not the totals, so a run cannot
  look as though it had billed arrears again.

## Corrections

Nothing is edited and nothing is deleted.

| Mistake                          | Correction                                                |
| -------------------------------- | --------------------------------------------------------- |
| A claim that never arrived       | `reject()` — the row stays, with its reason               |
| A confirmed payment that bounced | `reverse()` — a reversing posting; the original stays     |
| An invoice issued wrongly        | Void it and issue another                                 |
| A run that could not finish      | `markFailed()` with a reason; issued invoices stay issued |

A confirmed payment is immutable in its money, its method, its date and its
status, and its allocations are frozen — the same rule as an issued invoice,
for the same reason: somebody has been told this money was received and
applied.

## Surface

`GET /v1/seller/billing/standing` and `GET /v1/seller/billing/payments` join
the Phase 3 routes. SELLER role, read-only, no `onBehalfOf`.

Pending and rejected payments are both shown, because a seller who has sent
money needs to see it is waiting to be checked rather than be shown nothing and
send it again. `confirmedBy` is left out: which member of staff checked a
transfer is internal, and naming them invites them to be chased directly.

There is **no route** that records, confirms, rejects or reverses a payment,
and none that runs a settlement. Those are application services. A seller
marking their own payment confirmed is the single most valuable write in the
system to forge.

## What is not built

- **No payout.** `SELLER_PAYABLE` and `SELLER_SETTLEMENT_CLEARING` exist in the
  chart of accounts and nothing posts to them, because the platform does not
  yet collect a buyer's money and so owes sellers nothing. Paying a seller
  needs a provider, and none is approved for this corridor.
- **No netting.** `netSettlementEnabled` defaults off and nothing reads it.
  Setting a receivable against a payable is a contractual right of set-off, and
  the gross balances stay independent whether or not it is ever turned on.
- **No enforcement of the credit limit**, as above.
- **No scheduler.**
