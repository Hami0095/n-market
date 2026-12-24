# Webhooks

Inbound provider callbacks: what exists, what does not, and the rules any new
handler has to follow.

Related: [PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md),
[SECURITY.md](SECURITY.md).

## There is no billing webhook

No provider is approved for this corridor, so there is nothing to call back.
`WebhookEvent` exists in the schema from the original scaffold and the billing
domain does not use it.

What takes its place is **polling**, which for this platform is the better
answer anyway:

- `SellerPayoutsService.reconcile` asks the provider what happened, rather than
  waiting to be told.
- `ReconciliationService` checks the ledger against the invoices nightly.
- `POST /v1/payments/reconcile` settles collection payments whose webhook never
  arrived (pre-existing, keyed by `PAYMENT_RECONCILE_KEY`).

A pull is harder to spoof than a push and cannot be missed. A webhook is faster.
Both are needed eventually; only one is needed to be correct.

## Rules for any handler added later

These are not suggestions. Each one is a way this has gone wrong elsewhere.

**1. Verify the signature before parsing the body.** An unverified webhook is an
anonymous HTTP request asking to be believed about money. Verification needs the
raw bytes, so the route must be registered before any body parser rewrites them.

**2. Never trust the payload's amounts.** Take the provider's reference from the
body, then call the provider's own API to ask what happened. The body says what
somebody sent; the API says what the provider holds.

**3. Be idempotent on the provider's event id.** Providers retry, and they
retry on success. Record the event id and return 200 to one you have seen
before. The ledger is already keyed — `payout:paid:<payoutId>` posts once
whatever arrives — so a replay is harmless, but the handler should not have to
rely on that.

**4. Return 200 quickly, and do the work separately.** A handler that posts to
the ledger inline will eventually exceed the provider's timeout, and the
provider will retry what already succeeded. Record the event, acknowledge, and
let a job act on it.

**5. Never mark a seller paid from a webhook body alone.** Route it through
`reconcile`, which asks the provider. The constraint on `seller_payouts` will
refuse the row otherwise, which is the point of putting it there.

**6. Record the event before acting on it.** A webhook that arrived and was
processed, then lost, is indistinguishable afterwards from one that never
arrived.

## Where a handler would go

A `BillingWebhookController` in `src/modules/billing/`, outside the
`AccessTokenGuard` (a provider has no session) and behind signature
verification instead. It must not reuse the seller or admin controllers: those
authenticate a person, and a webhook is not a person.

Its only write should be to `billing_events`. Everything else follows from a
job reading that table — which keeps the authority on what happened in the
provider's API, where it belongs, and keeps the handler small enough to be
obviously correct.
