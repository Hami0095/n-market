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

### Connecting a real Meta app

The credentials this server needs are the **Instagram** app ID and secret, from
App Dashboard → Instagram → API setup with Instagram login → Business login
settings. They are not the Meta app ID shown at the top of the dashboard, which
is a different number; Business Login for Instagram authenticates against the
Instagram one, and passing the Meta one gets the authorize call rejected with
nothing diagnosable. `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` are the
accurate names and are read first; `META_APP_ID` / `META_APP_SECRET` still work.

What the Meta app itself needs:

- To be a **Business** type app. The Instagram product cannot be added to any
  other kind, and converting is not possible — a non-Business app has to be
  recreated.
- The **Instagram** product added, with "API setup with Instagram login".
- A **Redirect URL** under Business login settings matching `META_REDIRECT_URI`
  exactly, `/v1` prefix included. The dashboard sometimes appends a trailing
  slash, so check what it saved. Meta's documentation does not state whether a
  plain `http://localhost` URL is accepted and every example it publishes is
  HTTPS; if the dashboard refuses one, an HTTPS tunnel in front of the API is
  the only change needed.
- A **professional** Instagram account (Business or Creator) to connect. No
  linked Facebook Page is required for this login type.
- With only Standard Access — the default — the account must hold a role on the
  app. Advanced Access, for sellers with no role, needs App Review and Business
  Verification.

Meta documents `GET /me` and the token exchange as answering
`{"data": [ { … } ]}`, while both have historically answered with a flat object,
and the documented example is not valid JSON. The provider accepts either for
single-object calls and deliberately does not unwrap collection responses — a
seller with exactly one post would otherwise have their media list flattened
into that post.

OAuth `state` is a single-use row in `instagram_oauth_states`, not a cookie, so
the callback can prove the redirect belongs to a flow this server started, for
this store, and has not been replayed. The callback redirects only to the
configured portal origin — never to a value taken from the request.
