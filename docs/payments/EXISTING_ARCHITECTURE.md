# Existing payment architecture

Written from the code at `12030cc` on `feature/seller-ledger-settlement`, not from
intent. Everything below was read out of `apps/api/prisma/schema.prisma` and
`apps/api/src/modules/`. Where the code and the settlement brief disagree, the
disagreement is recorded rather than resolved.

## 1. What collects money today

Nothing. Checkout is cash on delivery only.

`apps/marketplace/lib/api/payments.ts` exports `onlinePaymentAvailable = false`
and offers `COD` as the one enabled method; the `ONLINE` option renders disabled
with the text "Card payment isn't available yet." There is no card page — the
former `apps/marketplace/app/checkout/pay/` route is gone.

On the API side `PaymentsModule` registers **no** collection provider and **no**
disbursement provider unless `PAYMENT_PROVIDER=mock`:

```ts
function collectionProviders(): PaymentProvider[] {
  switch (process.env.PAYMENT_PROVIDER?.trim()) {
    case "mock":
      return [new MockPaymentProvider()];
    default:
      return [];
  }
}
```

`ProviderMarketRouter` then refuses every market by name. That is deliberate: an
unconfigured deployment fails at the first attempted online checkout rather than
silently simulating a collection. Stripe is fully removed — no dependency, no
provider, no environment variable, no Connect route. The historical work is kept
only at the tag `backup/stripe-all-work-20261224`.

**Consequence for the ledger:** the platform currently holds no buyer money at
all. Under COD the courier hands cash to the seller. The only money that moves
towards the platform is what a seller owes it. Any ledger that records COD cash
as platform cash would be wrong from the first order.

## 2. Order and payment flow

`OrdersService.placeOrder` (`apps/api/src/modules/orders/orders.service.ts`),
inside one `prisma.$transaction`:

1. Prices the cart through `CheckoutService` (server-side; client prices are
   never trusted).
2. Splits the basket per seller with `splitAcrossSellers`.
3. Creates the `Order` with its `sellerOrders` and immutable `items`.
4. Creates **one `Payment` row per `SellerOrder`** via `tx.payment.createMany`,
   each carrying `amount` and a snapshotted `platformFee`.
5. Re-reads the order with `items`, `payments` and `sellerOrders`.

Order-level payment status is then derived, not stored twice:
`rollUpPaymentStatus` reports `FAILED` if any payment failed, `PAID` only if
_every_ payment is paid, `REFUNDED` if all are refunded, else `PENDING`.

### 2.1 The per-seller split

`apps/api/src/modules/orders/seller-split.ts` is pure and integer-only. It
returns `SellerShare { storeId, goods, deliveryShare, amount, commission,
platformFee }` in minor units and asserts two invariants rather than assuming
them:

```
sum(amount)   === goods total + delivery fee
platformFee   <= amount, for every seller
```

Delivery is allocated by the largest-remainder method: proportional shares are
floored, then leftover minor units go to the largest discarded remainders, so
the parts sum exactly to the whole. The all-zero-weights case spreads evenly.
15 tests cover this, including a sweep of 30 basket/delivery combinations and a
zero-decimal currency.

`platformFee = commission + deliveryShare` — delivery was never the seller's to
earn. The seller nets `goods - commission`.

**This is the arithmetic the ledger must post, unchanged.** The split already
produces exactly the per-seller figures a double-entry transaction needs.

### 2.2 Minor units

`apps/api/src/infrastructure/providers/minor-units.ts` converts between decimal
strings and integer minor units using `BigInt` and a `ZERO_DECIMAL` currency
set. Its own comment states the reason: `Number("0.29") * 100` is
`28.999999999999996`. No float touches money in this path.

## 3. Database entities that hold money

| Model                | Key fields                                                                                                                                  | Status                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `Order`              | `currency` default `PKR`, `total`, `subtotal`, `deliveryFee`, `platformFee`, `discount`, all `Decimal(12,2)`; `paymentMethod` default `COD` | live                      |
| `OrderItem`          | `productNameSnapshot`, `skuSnapshot`, `variantSnapshot`, `purchasePriceSnapshot`, `quantity`                                                | live, immutable snapshots |
| `SellerOrder`        | `orderId`, bare `storeId`, `status`, `shipment?`, `payment?`                                                                                | live                      |
| `Payment`            | `orderId`, `sellerOrderId` (unique, nullable for pre-split rows), `status`, `amount`, `platformFee`, `provider`                             | live                      |
| `PaymentTransaction` | `paymentId`, `providerReference`, `status`, `rawPayload`                                                                                    | live (audit of attempts)  |
| `WebhookEvent`       | provider event de-duplication                                                                                                               | live                      |
| `Refund`             | `paymentId`, `amount`, `reason`, `status String`                                                                                            | live, unexercised         |
| `Commission`         | `sellerOrderId`, `amount`, `status String`                                                                                                  | **dead**                  |
| `Settlement`         | `sellerId`, `amount`, `status String`                                                                                                       | **dead**                  |
| `SellerLedger`       | `sellerId`, `amount`, `entryType String`, `referenceId`                                                                                     | **dead**                  |

"Dead" is literal: `grep -rn "commission\.|settlement\.|sellerLedger\." src`
returns nothing but a comment in a test. These three tables have never been
written to by any code path.

Five modules are empty shells containing only `@Module({})` — `commissions`,
`settlements`, `refunds`, `fulfilment`, `inventory`.

## 4. Limitations that matter for settlement

**4.1 `SellerLedger` is not a ledger.** It is a flat list of signed amounts with
a free-text `entryType` and no counter-account, no transaction grouping, no
balance guarantee and no immutability. A row in it cannot be checked against
anything. It is a mutable running total in disguise, which is exactly what the
brief forbids as a source of truth. It must be superseded, not extended.

**4.2 Money is stored as `Decimal(12,2)`, not integer minor units.** The brief
requires minor units. Rewriting `Order`/`Payment` to `BigInt` would be a
destructive migration across live order history for no financial gain —
`Decimal(12,2)` in PostgreSQL is exact, not binary floating point. The decision
taken here is a **boundary**: the ledger stores `BigInt` minor units, orders and
payments keep `Decimal(12,2)`, and `minor-units.ts` is the only crossing.
Amounts are converted at the edge and never arithmetically mixed.

**4.3 `SellerOrder` has no foreign key to `Store`.** It carries a bare
`storeId`. `PaymentsService.startPayment` already works around this by batch-
fetching stores separately. Ledger accounts are owned per store, so the ledger
must either add that relation or likewise carry a bare `storeId`. Phase 1 keeps
the bare `storeId` to avoid touching the order tables.

**4.4 `Commission` is keyed on the right dimension but is otherwise unusable.**
`sellerOrderId` is correct — commission is earned per seller per order — but
there is no relation, no unique constraint and a `String` status. It is the
natural attachment point for delivery-triggered commission in a later phase and
should be rebuilt rather than reused as is.

**4.5 `status` is a free-text `String` on `Refund`, `Commission` and
`Settlement`.** No enum, so no database-level guarantee against a typo'd state.

**4.6 There is no idempotency key anywhere in the money path** except
`Payment.id` reused as `attemptKey`, and `WebhookEvent` for provider callbacks.
A financial posting API needs its own.

## 5. Conflicts between the code and the brief

| Topic                         | Code today                                                     | Brief                             | Resolution                                                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commission basis              | `PLATFORM_COMMISSION_BPS`, percentage of goods                 | **PKR 1 per item**                | Conflict. The ledger is basis-agnostic; it posts whatever amount the commission engine computes. Changing the basis is a later phase and needs its own snapshot column on the order item. |
| Commission trigger            | Snapshotted at order placement                                 | Earned on **successful delivery** | Not a conflict: snapshot at placement, _recognise_ on delivery. The ledger separates the two with a pending-commission account.                                                           |
| Delivery fee                  | Platform keeps it (`platformFee = commission + deliveryShare`) | Not specified                     | Kept as is, posted as a separate revenue line so it can be split out later.                                                                                                               |
| Currency                      | `PKR`, hard-coded `ORDER_CURRENCY`                             | PKR                               | Agrees. Ledger accounts are still per-currency so this is not baked in.                                                                                                                   |
| Stripe Connect for SE sellers | Removed entirely                                               | "Preserve if it already exists"   | The user explicitly overrode the brief here. Stripe stays out.                                                                                                                            |
| Card checkout                 | Removed                                                        | "Do not break existing checkout"  | Same override. COD checkout is preserved; card checkout was removed on instruction.                                                                                                       |

## 6. Migration strategy

1. **Add, do not alter.** Phase 1 introduces new `ledger_*` tables only. No
   existing column changes type, and no existing row is rewritten.
2. **Leave the dead tables in place for now.** `SellerLedger`, `Commission` and
   `Settlement` hold no rows and are referenced by no code, so dropping them is
   safe but is a separate, reviewable migration. They are documented as
   superseded here so nobody builds on them in the meantime.
3. **Backfill is deferred.** The two existing orders predate the ledger. A
   backfill posting historical commission is a decision about whether those
   orders are billable at all, which is the user's call, not a migration detail.
4. **Immutability is enforced in the database**, not only in the service, by
   `BEFORE UPDATE OR DELETE` triggers on `ledger_transactions` and
   `ledger_entries`. A service-level guard alone would be bypassed by any future
   `prisma.ledgerEntry.update` or a psql session.
5. **Balance is derived, never stored.** There is no balance column anywhere, so
   there is nothing to drift.

## 7. What Phase 1 deliberately does not do

No online collection, no payouts, no invoices, no settlement runs, no frontend.
Those depend on a correct posting foundation and on provider decisions that are
not yet made. See `LEDGER_DESIGN.md` for the schema and
`IMPLEMENTATION_STATUS.md` for what remains.
