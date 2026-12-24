# Provider integration

How an external payment or disbursement provider reaches this system, and why
none currently does.

Related: [REGULATORY_CONSTRAINTS.md](REGULATORY_CONSTRAINTS.md),
[SETTLEMENT_FLOW.md](SETTLEMENT_FLOW.md), [WEBHOOKS.md](WEBHOOKS.md).

## Two boundaries, not one

`PaymentProvider` collects money. `PayoutProvider` sends it. They are separate
interfaces because **reach is asymmetric**: a platform can collect in markets it
cannot pay into. Collapsing them would let a provider claim a market it only
half serves, and the half it cannot serve is the one a seller finds out about
after the sale.

## A provider declares what it can do

```ts
readonly capabilities: PayoutCapabilities;
```

Reach is **declared, not discovered**. A provider that cannot reach a country
says so in `capabilities`; it does not fail at payout time. That is the
difference between refusing to create a payout and creating one that sits
unpayable while a seller waits.

A destination carries its own terms:

```ts
type PayoutDestination = {
  country: CountryCode;
  currency: CurrencyCode;
  rail: "LOCAL_BANK" | "WIRE";
  requiredRecipientFields: readonly string[];
  requiresAccessRequest: boolean;
};
```

`requiredRecipientFields` is opaque on purpose — what Pakistan requires is not
what Ireland requires, and encoding either in the interface would date
instantly. `requiresAccessRequest` marks a capability that needs provider
approval before production use; `ProviderMarketRouter.payoutRouteFor` treats
such a destination as unusable, so a gated capability cannot be reached by
accident.

## Routing

`ProviderMarketRouter` picks the provider:

- **Collection** — every provider that covers the country, currency and method,
  local acquiring first. Local rails authorise better and carry no FX.
- **Payout** — the first configured provider with a matching destination that is
  not access-gated. No match raises `MarketNotServedError`.

`SellerPayoutsService.routeFor` catches only that error and returns `null`. A
market nobody serves is an answer; every other failure is a real one and is left
to propagate.

## The payout lifecycle

```
create     → PENDING      nothing sent, nothing posted
instruct   → INSTRUCTED   provider accepted; DEBIT payable / CREDIT clearing
reconcile  → PAID         provider CONFIRMED;  DEBIT clearing / CREDIT cash
           → FAILED       provider said no;    clearing posting reversed
```

The gap between `INSTRUCTED` and `PAID` is the entire point.

An instructed payout is **not** paid. The amount has moved out of
`SELLER_PAYABLE` and into `SELLER_SETTLEMENT_CLEARING` — still a liability,
just one in flight. The seller is owed it until the provider says otherwise.

**The provider is the only authority on whether a seller was paid.** There is no
`markPaid` method on `SellerPayoutsService` for anybody to call by mistake: the
only path to `PAID` runs through `reconcile`, which asks
`verifyPayoutStatus` and records the answer. And the table refuses a `PAID` row
without a provider reference, a confirmation time and a posting behind it, so
even a direct `UPDATE` cannot produce one.

A provider that answers `FAILED` to the instruction itself has taken nothing, so
nothing is posted at all — a reversal of a posting that was never made would be
two entries describing an event that did not happen.

## Money crosses the boundary as a decimal string

The ledger works in integer minor units. `PaymentProvider` and `PayoutProvider`
speak `Money { amount: string; currency }`.

Converted once, at the edge, by `fromMinorUnits`. No float touches a figure on
its way to a provider, and nothing inside the system ever holds a decimal
string.

## Configuration

A provider reports `configured: false` when the server has no credentials for
it. The router skips unconfigured providers rather than attempting them, so a
missing key is a market that is not served rather than a request that fails
mid-flight.

**No provider credential is ever committed.** Keys come from the environment;
see `.env.example`.

## The mock providers

`MockPayoutProvider` **never reports a payout as `PAID` and never reports a
recipient as `READY`.**

That is deliberate and should not be "fixed". A seller who appears payable
without a real provider behind them is a seller the platform will fail to pay,
and a settlement marked discharged against a payout that never happened has to
be unpicked from the ledger by hand. The mock's job is to let the code run
locally, not to pretend money moved.

The consequence: with the mock configured, a payout can be created and
instructed but will never reach `PAID`. The tests prove `PAID` works by using a
provider double that does confirm.

## Adding a real provider

1. Implement `PayoutProvider` or `PaymentProvider` in
   `src/infrastructure/providers/`.
2. Declare `capabilities` honestly, including `requiresAccessRequest`.
3. Return `configured: false` without credentials.
4. Register it in the factory in `payments.module.ts`.
5. Add its keys to `.env.example` with empty values.

Nothing else changes. `SellerPayoutsService` resolves its provider through the
router on every call, so switching provider is configuration — which is the
reason the boundary exists.
