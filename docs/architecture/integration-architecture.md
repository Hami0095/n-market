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
