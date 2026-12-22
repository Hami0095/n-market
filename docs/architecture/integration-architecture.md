# Integration architecture

Instagram, media storage, email and payment provider implementations are provider interfaces, not direct business dependencies. The local foundation requires no real credentials. A mock payment adapter must never return a successful real transaction; it is for explicit local simulation only.

Webhooks verify provider signatures, persist processing state and are idempotent. Outbound events use retryable delivery and preserve attempts and availability times.

## Instagram

`InstagramProvider` is the boundary. `MetaGraphInstagramProvider` speaks the
Instagram API with Instagram Login; `UnconfiguredInstagramProvider` stands in
when the server has no Meta credentials and fails every call with the reason.
There is deliberately no mock that reports a successful connection: a seller
acting on a fake "connected" badge would be curating a storefront that nothing
updates.

The provider holds no seller state. Every call that needs a token takes it as
an argument, so it can be replaced by a fake in tests without a database.

Three rules govern the integration.

- **The token is the server's alone.** It is encrypted at rest with
  AES-256-GCM under `CREDENTIAL_ENCRYPTION_KEY`, never returned by an
  endpoint, never logged, and never placed in a URL that is recorded. Without a
  key the API refuses to connect an account rather than storing a token
  weakly.
- **Media is mirrored, never linked.** Instagram's CDN URLs are signed and
  expire, so storing one gives a seller a storefront whose pictures break
  within days. Bytes are fetched once, checked for type and size, and written
  to our own storage. Downloads are restricted to Instagram's own hosts, so a
  tampered media URL cannot turn a sync into a request against an arbitrary
  server.
- **A sync never publishes.** Posts arrive as `PENDING`. What a customer sees
  changes only when the seller says so.
- **Photos only.** There is no `VIDEO` content kind. Video and reels are
  skipped with a reason the seller can see, and `thumbnail_url` is not
  requested at all — a still frame pulled from a video is not the seller's
  photography, and a kind the sync cannot mirror is one every reader must
  handle and no writer can produce.

OAuth `state` is a single-use row in `instagram_oauth_states`, not a cookie, so
the callback can prove the redirect belongs to a flow this server started, for
this store, and has not been replayed. The callback redirects only to the
configured portal origin — never to a value taken from the request.

## Payments and payouts

Money has two boundaries, not one. `PaymentProvider` takes money from a buyer;
`PayoutProvider` gets money to a seller. They are separate interfaces because
provider reach is asymmetric: this platform collects in markets it cannot pay
into, and a single interface would let a provider claim a market it only half
serves. The half it cannot serve is the one a seller discovers after the sale.

`ProviderMarketRouter` resolves each direction independently, per market. Three
rules govern it.

- **Capabilities are declared, not assumed.** Each provider states the
  countries, currencies and methods it handles, and on the payout side the rail
  and the recipient fields each destination requires. The router reads that
  instead of hard-coding a provider per market, so adding a market is a
  configuration change and an unreachable market is a visible one.
- **An unconfigured provider is never selected.** A provider without
  credentials cannot move money. Treating it as available would turn a
  deployment mistake into an order that can never settle.
- **A gap fails loudly, on the side that is missing.** `MarketNotServedError`
  names the direction, country and currency, because the fix is usually
  commercial — request a capability, add a provider, or stop selling into the
  market — and whoever reads the log needs to know which market.

Local acquiring wins over cross-border acceptance when both reach a market:
cross-border authorises materially worse and carries FX on every transaction.

### Stripe's reach, as of 2026-12-22

`StripeConnectPayoutProvider` declares real capabilities while reporting
`configured: false`, in the same spirit as `UnconfiguredInstagramProvider`:
there is deliberately no implementation that reports a successful payout,
because a seller acting on a fake payout is a seller chasing money that was
never sent. Its capabilities are real even though its calls are not, so the
router can answer "can we pay a seller in Karachi?" before any Stripe API code
exists.

What the capabilities encode, verified against Stripe's documentation:

- **Connect cross-border payouts require both ends in one set** of the US, UK,
  EEA, Switzerland, Canada, Singapore and Australia. India, Pakistan and
  Bangladesh are not in it.
- **Global Payouts does reach all three**, but sending is generally available
  from GB and US only and is in private preview for EEA senders. Those
  destinations are therefore marked `requiresAccessRequest`, and the router
  will not select them until the request is granted.
- **Pakistan is wire only.** PKR has no local bank method, and the destination
  additionally requires an ID and a non-PO-box address.

### The Stripe implementation

`StripePaymentProvider` collects; `StripeConnectPayoutProvider` disburses. Both
are real calls against the Stripe SDK, pinned to one API version so an
account's default cannot change response shapes underneath them.

- **Separate charges and transfers.** The PaymentIntent is created on the
  platform account with no `transfer_data`, because a cart spans several stores
  and neither direct nor destination charges can split one payment across them.
  It also lets the platform hold funds until a seller order is fulfilled, which
  destination charges cannot do. Transfers to sellers are a separate step owned
  by settlements.
- **The platform is merchant of record.** Its name is on the buyer's statement
  and disputes debit its balance, which is why connected accounts are created
  with platform-owned fees and losses and no Stripe dashboard.
- **Both secrets or nothing.** The provider reports `configured: false` without
  a webhook signing secret as well as without a key: a key alone can take money
  it cannot then confirm, so every webhook would be refused and no order would
  settle.
- **Idempotency keys are derived from our own identifiers** — the order, the
  refund, the settlement — so a replayed checkout cannot charge a buyer twice
  and a retried settlement cannot pay a seller twice.
- **`succeeded` is the only status that means paid.** `requires_capture` is
  authorised but uncollected; treating it as paid dispatches goods against
  money the platform has not taken.
- **Amounts convert through string arithmetic.** `Number("0.29") * 100` is
  28.999999999999996, and a cent of silent drift per order only surfaces when a
  settlement fails to reconcile months later. Zero-decimal currencies are held
  in a list, because sending minor units for one of those overcharges a
  hundredfold.

Webhook verification needs the exact bytes Stripe signed, so the route hands
the raw body to `verifyWebhook`; a parsed and re-serialised object will not
verify. `main.ts` boots with `rawBody: true` for exactly this reason, and the
route refuses outright if the raw body is missing rather than trusting a body
it cannot authenticate.

### Paying for an order

`POST /payments/orders/:orderId/intent` and `POST /payments/webhook/:provider`
have deliberately opposite trust models. The first needs a logged-in customer
who owns the order and accepts no amount — the price is read from the order
row, so a caller can say which order to pay for but not what it costs. A
missing order and someone else's order get the same answer, so the endpoint
cannot be used to discover order ids.

The second carries no session, because the provider has none. It is
authenticated by its signature alone. Once verified, the event is claimed by
inserting its id into `webhook_events` with `ON CONFLICT DO NOTHING`: the
insert is the claim, so a provider retry — after a timeout, a 500, or a deploy
landing mid-request — loses on the unique constraint instead of marking an
order paid a second time, and two concurrent deliveries cannot both run the
handler. A duplicate still answers 200, because a provider told "error"
retries, and retrying a handled event is noise.

Applying an event moves the payment and the order inside one transaction, so
an order is never left paid with no transaction recorded against it. An event
for an intent this platform never created is recorded and acted on by nothing.

Collection in these markets is a separate question from payout and is not
settled by the above. An EEA platform charging Indian, Pakistani and
Bangladeshi buyers is doing cross-border international acceptance, not local
acquiring: no domestic rails, worse authorisation, FX throughout. Domestic
Indian acceptance needs a registered Indian business on an invite-only Stripe
India account.
