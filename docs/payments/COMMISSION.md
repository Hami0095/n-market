# Commission

What the platform charges a seller, when it has earned it, and how that reaches
the ledger. Read `LEDGER_DESIGN.md` first.

## 1. The rate

**PKR 1 per item**, configurable as
`PLATFORM_COMMISSION_PER_ITEM_MINOR` in minor units (so `100`).

A flat fee per item, not a percentage of the sale. That is a commercial
decision rather than a technical one, and it lives in
`apps/api/src/modules/commissions/commission-policy.ts` so it lives in exactly
one place.

A malformed value **stops the checkout**. It does not fall back to the default:
a typo in a deployment variable should fail loudly at the first order, not bill
every seller the wrong amount for a month and be discovered in a statement.

## 2. The rate is snapshotted, per item

`OrderItem.commissionPerUnitMinor` records the rate in force when the order was
placed. Billing reads that column; it never re-reads the configuration.

The rate is allowed to change. What a seller was charged for a sale they have
already made is not. A basket placed either side of a rate change bills each
line at the rate it was sold under, because the rate is on the line rather than
on the order.

`OrderItem.sellerOrderId` was added alongside it. Commission is charged per
item and earned per seller order, so the two have to be joinable; without it the
link runs variant → product → store, which is three joins to answer a question
the order already knows the answer to.

## 3. The cap

Commission is capped at the value of the seller's goods.

A flat per-item fee can otherwise exceed what a cheap item sold for — PKR 1 on
an item priced at PKR 0.50 — which would leave the seller owing more than they
earned, and would make `platformFee` larger than the amount charged to the
buyer, breaking an invariant `splitAcrossSellers` asserts.

The cap applies **per seller, not per item**. A basket holding one cheap item
and one ordinary one is charged in full; the cap bites only when a seller's
whole share is worth less than the fee on it.

## 4. When it is earned

**On confirmed delivery.** Not at placement.

Nothing is posted to the ledger when an order is placed. An undelivered order
has earned the platform nothing, and recognising revenue that may never exist
and then reversing it puts noise in the book for no benefit.

`FulfilmentService.confirmDelivery` is the trigger. The status change and the
ledger posting happen in **one database transaction**:

- If the posting fails, the order is not delivered either.
- There is no state in which a seller is marked delivered but never billed —
  nothing would ever look at that order again — or billed for a delivery that
  was not recorded.

The seller order row is locked `FOR UPDATE` for the length of the transaction,
so two confirmations arriving together cannot both read the old status and both
proceed. The transition table refuses a move out of a terminal status, so a
delivered order cannot be delivered again; the ledger's idempotency key is the
second line of defence, not the first.

`storeId` is checked against the seller order rather than trusted. A seller must
not be able to confirm a delivery — and so bill a commission — on an order that
is not theirs.

## 5. The posting

```
On confirmed delivery of a seller order:
  DEBIT   SELLER_RECEIVABLE (store)   commission + delivery
  CREDIT  COMMISSION_REVENUE          commission
  CREDIT  DELIVERY_REVENUE            delivery
```

`PLATFORM_CASH` is not touched. Under cash on delivery the courier hands the
buyer's money to the seller; the platform never holds it. What the posting
records is the debt the seller now owes.

The figures come from two snapshots, not from a recomputation:

- **commission** is the sum of `commissionPerUnitMinor × quantity` over the
  seller order's items.
- **delivery** is whatever is left of `Payment.platformFee` once commission is
  taken out.

Delivery is derived from the payment rather than by re-splitting the order,
because re-splitting could disagree with what the buyer was actually charged,
and the charge is the authority. If the two snapshots contradict each other —
more commission on the items than the charge ever kept — billing **refuses**.
Guessing which of the two is right would bill a seller for money that was never
collected.

A line is omitted when its amount is zero, and nothing at all is posted when
the seller owes nothing, rather than writing an empty transaction.

`occurredAt` is when the delivery happened, not when the job processed it. A
delivery confirmed on Sunday night and posted on Monday morning belongs in
Sunday's settlement week.

## 6. Returns

`FulfilmentService.recordReturn` reverses the fee: a new transaction with the
same accounts and amounts on the opposite sides, linked to the original.

The original stays in the book. A seller reading their statement needs to see
that the platform billed and then unbilled, not a history where the charge
never existed. Returning an order that was never delivered is refused, and
returning one that was never billed posts nothing.

## 7. What is not here

The trigger is an application service with **no HTTP route**. The seller orders
API does not exist — the seller portal's orders screen still reads mock data —
so nothing can currently call `confirmDelivery` from outside the process.
Giving it a route now would mean guessing the read model that route has to
return.

That is the next piece of work, and it is the one thing standing between this
and commission actually accruing. See `IMPLEMENTATION_STATUS.md`.
