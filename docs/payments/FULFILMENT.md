# Fulfilment and the seller orders API

How a seller moves their part of an order along, and why the delivery
confirmation is the one that matters. Read `COMMISSION.md` first.

## 1. Seven stages over five statuses

The portal shows seven stages. The database has five order statuses. They do
not line up, and they do not need to: a **stage is derived**, every time, from
the seller order's status, its shipment, and whether the seller has closed it.

| Stage        | Derived from                              |
| ------------ | ----------------------------------------- |
| `NEW`        | `SellerOrder.status = PENDING`            |
| `ACCEPTED`   | `CONFIRMED`, shipment absent or `PENDING` |
| `PROCESSING` | `CONFIRMED`, shipment `PACKING`           |
| `DISPATCHED` | `CONFIRMED`, shipment `DISPATCHED`        |
| `DELIVERED`  | `FULFILLED`, `completedAt` null           |
| `COMPLETED`  | `FULFILLED`, `completedAt` set            |
| `CANCELLED`  | `CANCELLED`                               |
| `RETURNED`   | `REFUNDED`                                |

Extending the enum to seven was the alternative, and it was rejected: it would
change the meaning of a column the buyer side, payments and reconciliation all
read, for the sake of two stages that are facts about a **consignment** rather
than about an order. `Shipment` already exists for exactly that, and already
carries the courier and tracking number the portal collects on dispatch.

Packing and dispatch therefore leave `SellerOrder.status` alone. Only the
stages that are about the order itself move it.

A stage is never stored. A stored stage would be a second account of the same
facts, free to disagree with the first.

### `completedAt`

One nullable column on `SellerOrder`, added for this. "Delivered" and "closed"
are both `FULFILLED`, and the portal shows them as different stages. Closing
has **no financial effect** — the platform earned its fee on delivery — and
exists only as the seller acknowledging an order is done with.

## 2. The ladder

```
NEW → ACCEPTED → PROCESSING → DISPATCHED → DELIVERED → COMPLETED
 └───────┴────────────┴──→ CANCELLED              └──┴──→ RETURNED
```

`ALLOWED_STAGES` in `seller-order-stage.ts` states this as data rather than as
a chain of ifs. Three properties are enforced by test rather than by reading:
no stage leads back to itself, no move goes backwards down the ladder, and no
move leaves a terminal stage.

- **Cancellation stops at dispatch.** Once goods are with a courier, the way
  back is a return, not a cancellation.
- **A return is reachable only from a delivered or closed order**, and is **not
  offered to the seller**. A seller unwinding a bill they are the one paying is
  a support action. `FulfilmentService.recordReturn` exists; no route reaches
  it.
- **Cancelling restocks. Returning does not.** Goods that may never come back
  should not go on sale again on the strength of a status change.

That a delivered order cannot be delivered again is the business-level guard
against a second billing. The ledger's idempotency key is the second line of
defence, not the first.

## 3. The API

```
GET   /v1/seller/orders?status=&q=
GET   /v1/seller/orders/:reference
PATCH /v1/seller/orders/:reference/status
```

**`onBehalfOf` is not accepted**, unlike the catalogue and content endpoints.
Confirming a delivery bills the seller a commission and writes to the ledger,
and an assisting admin should not be able to create a charge against a seller's
account on their behalf. If that is ever wanted it needs its own delegated
permission and its own audit trail, not a quiet reuse of an existing grant.
`StoreAccessService.resolveOwn` exists so this endpoint does not have to ask
for a permission that the owner path ignores.

Scoping is **by `storeId` in the query**, not by filtering afterwards. A
reference belonging to another store is a 404, not a redacted view. The
transition service checks the acting store against the seller order again,
inside the locked transaction, so neither layer relies on the other.

`PATCH` returns the order **re-read**, not assembled from the request. The
caller renders the state the server reports rather than the state it asked for.

### What a seller sees

Every figure is **that seller's share**, not the order's. A basket spanning two
sellers is two seller orders, two payments and two sets of items; showing one
seller the order's totals would show them another seller's revenue.

| Field         | Source                                                      |
| ------------- | ----------------------------------------------------------- |
| `subtotal`    | the seller's own items, at their snapshotted prices         |
| `deliveryFee` | `Payment.platformFee` less the commission on those items    |
| `platformFee` | `Payment.platformFee` — everything the platform keeps       |
| `total`       | `Payment.amount` — what the buyer was charged for this part |

Amounts are exact to the paisa, not rounded to whole rupees. A commission of
PKR 1 an item makes the paisa meaningful, and a seller reading what they are
owed should see the figure the ledger holds. The buyer-facing order mapper in
`orders.service.ts` still rounds; that is a pre-existing inconsistency and
changing it would change what the marketplace renders.

A returned order reads as `CANCELLED` to the portal, which has no stage for a
return. That narrows the truth rather than losing it: the ledger holds the
reversal and the timeline holds the event.

### The timeline

Built from `ShipmentEvent` rows, written as each stage happens. The whole
ladder is returned with a time against the stages reached and `null` against
those not reached, so a seller looking at a delivered order sees when it was
packed and when it was dispatched rather than six copies of one timestamp.

The shipment is created when the order is **accepted**, so every stage after
that has somewhere to record itself.

## 4. Atomicity, and the bug it caught

The stage change and the ledger posting are one database transaction. If the
posting fails the order is not delivered either: a seller marked delivered but
never billed would be invisible, because nothing would ever look at that order
again.

The row is locked `FOR UPDATE` for the length of the transaction, so two
confirmations arriving together cannot both read the old stage and both find
their move legal.

Two things were needed to make that work against a managed database, and both
were found by running the flow end to end rather than by a test:

1. **Ledger accounts are resolved outside the caller's transaction.** An
   account is reference data; one created for a posting that then rolls back is
   an empty row that states nothing. Creating them inside added up to six round
   trips to a path holding a row lock.
2. **The transaction is given 20 seconds, not Prisma's default 5.** A delivery
   confirmation does the lock, the stage change, the consignment, its event and
   the posting. Against a remote database that is five network round trips too
   many, and the transaction expired on the one action that bills the seller —
   a 500 where the seller had done nothing wrong.

Both are covered by tests now, but neither could have been: a fake transaction
is instant.
