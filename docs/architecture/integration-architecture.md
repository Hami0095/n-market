# Integration architecture

Instagram, media storage, email and payment provider implementations are provider interfaces, not direct business dependencies. The local foundation requires no real credentials. A mock payment adapter must never return a successful real transaction; it is for explicit local simulation only.

Webhooks verify provider signatures, persist processing state and are idempotent. Outbound events use retryable delivery and preserve attempts and availability times.

## Instagram

`InstagramProvider` is the boundary. `MetaGraphInstagramProvider` speaks the
Instagram API with **Unified Login**; `UnconfiguredInstagramProvider` stands in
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
- **An import never rewrites the seller's own words.** Imported profile
  information lands in `store_instagram_profiles`; the store's `name`, `bio`
  and `logoUrl` are written only by the seller. Showing an imported bio or
  photo in public is a per-field opt-in that defaults to off, and is applied
  where the page renders rather than by replacing stored values — so reversing
  it needs nothing restored. A field Meta stops returning switches itself off,
  because a choice that claims to show something unavailable is a lie to the
  seller.
- **An undocumented field is treated as undocumented.** `biography` is not in
  Meta's field list for Instagram API with Instagram Login. It is requested on
  its own so its rejection cannot cost the rest of the profile, and a missing
  bio is reported to the seller as "Instagram did not give us one" rather than
  as an empty bio or a fault.
- **A sync never publishes.** Posts arrive as `PENDING`. What a customer sees
  changes only when the seller says so.
- **Photos only.** There is no `VIDEO` content kind. Video and reels are
  skipped with a reason the seller can see, and `thumbnail_url` is not
  requested at all — a still frame pulled from a video is not the seller's
  photography, and a kind the sync cannot mirror is one every reader must
  handle and no writer can produce.

### Why Unified Login

This integration first spoke Instagram API with **Instagram Login**. It cannot:
Meta states that newly created apps can't set up that API at all, so the
dashboard offers no "API setup with Instagram login" on a fresh app. Unified
Login is what Meta recommends for new integrations and is the only setup new
features ship on. Facebook Login was the other option and was rejected because
it requires the seller's Instagram account to be linked to a Facebook Page —
a condition many small sellers do not meet.

What changed at the boundary, all inside one provider file:

|             | Instagram Login                              | Unified Login                                |
| ----------- | -------------------------------------------- | -------------------------------------------- |
| Authorize   | `instagram.com/oauth/authorize` with `scope` | `facebook.com/dialog/oauth` with `config_id` |
| Credentials | Instagram app ID/secret                      | **Meta** app ID/secret                       |
| Host        | `graph.instagram.com`                        | `graph.facebook.com`                         |
| Account     | `/me`                                        | `/me/assigned_instagram_accounts`            |
| Token       | Instagram User token, refreshable            | Business Integration System User token       |
| Permission  | `instagram_business_basic`                   | `instagram_basic`                            |

Consequences worth knowing:

- **`/me` is not the seller.** The token belongs to the client's business
  portfolio, so `/me` is a system user with no media and no profile. Every read
  resolves the Instagram account id first and addresses it directly. A seller
  who shares more than one account has the first taken, recorded by id; the
  rest are ignored rather than guessed between.
- **No `scope`.** Permissions come from the dashboard configuration named by
  `META_LOGIN_CONFIG_ID`. Every permission left in that configuration has to
  clear App Review before a seller without a role on the app can connect, so
  the configuration should hold `instagram_basic` and nothing more than it must.
- **No token refresh.** Unified Login issues an authorization-code grant only,
  and renewing a system user token needs the BISU Token Management API with
  `business_management` — far more access than this reads. The configured
  default never expires; a token that has been set to expire is not renewed
  behind the seller's back, it asks them to connect again.
- **`account_type` does not exist** on Meta's IG User node. Nothing reads it,
  and it is not reported as a field Meta withheld — it was never there to
  withhold. Meta enforces the business/creator requirement at authorization.
- **`biography` is documented here**, with a worked example, unlike on the
  Instagram Login node. It is read in the same request as everything else.
- **`caption` carries an "Instagram API with Facebook Login only" note** on
  Meta's IG Media reference. That note may be stale, but Graph rejects a whole
  request over an unsupported field, so the media page is fetched with
  `caption` and, if refused, once more without it. Posts then arrive with no
  caption and the seller is told, rather than the library coming back empty.
- **`appsecret_proof`** accompanies every token-bearing call, so an app that
  turns on "require app secret proof" keeps working. It is an HMAC of the
  token; the secret itself is never sent.

Setup gates, all of them real blockers:

- A **business portfolio must own the app** — the "API setup with Unified
  login" tab appears only then.
- The configuration needs the **"Instagram Login Compatible"** label, or the
  seller is never offered the Instagram option.
- The redirect URL **must be HTTPS**. `http://localhost` will not do; local
  development needs an HTTPS tunnel in front of the API.
- Test users are not supported. Invite your own account as an **Instagram
  Tester** and accept from Instagram web, under Settings → Website permissions
  → Apps and websites → Tester Invites.
- Standard Access serves only accounts holding a role on the app. Anything
  wider needs **App Review and Business Verification**, and Live mode.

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

### Connected accounts (Accounts v2)

`ConnectAccountProvider` is a third boundary, separate from both of the above.
It covers account lifecycle only — create, onboard, and answer whether a seller
may yet be paid. It is not a payout interface: under destination charges this
server never initiates the transfer, Stripe moves funds to the connected
account on payment success.

`StripeConnectAccountProvider` creates accounts on the **Accounts v2** API with
one fixed configuration, agreed with Stripe before any code was written:

| Field                                        | Value            | Why it cannot be revisited                                            |
| -------------------------------------------- | ---------------- | --------------------------------------------------------------------- |
| `dashboard`                                  | `express`        | Permanent per account.                                                |
| `defaults.responsibilities.fees_collector`   | `application`    | Cannot be changed after creation.                                     |
| `defaults.responsibilities.losses_collector` | `application`    | Cannot be changed after creation.                                     |
| `configuration`                              | `recipient` only | No `merchant` configuration, so a seller cannot charge buyers itself. |

The platform is therefore the merchant of record for every sale, pays the
Stripe fees, and absorbs disputes and refunds in the first instance. An Express
seller can see neither, which is why dispute and refund recovery must be
webhook-driven here rather than left to the seller.

**Readiness has exactly one definition.** A seller is payable when

```
configuration.recipient.capabilities.stripe_balance.stripe_transfers.status === "active"
```

and at no other time. `charges_enabled` is not consulted: an account can be
able to take its own charges and still refuse a transfer from this platform,
and the two look identical from outside until a sale has already happened.
A missing or unrecognised capability reads as _not_ payable — a missing field
is a reason to wait for the webhook that confirms readiness, not to assume it.
`Store.stripeTransfersActive` caches this one value and is refreshed from
account webhooks; checkout reads the cache rather than calling Stripe per
order.

**An account id is never accepted from a client.** It is written only from
Stripe's create response, and `stores.stripeAccountId` carries a unique index,
because two stores sharing an account would route one seller's money to
another. The frontend receives only an Account Session client secret.

**Sellers outside Connect's reach cannot be registered at all.**
`STRIPE_CONNECT_SELLER_COUNTRIES` declares who can be, and the provider refuses
anything else before calling Stripe. Pakistan is deliberately absent: it is
outside the cross-border set above, so no configuration of this provider
reaches it, and PK sellers continue to be paid outside Stripe.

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
