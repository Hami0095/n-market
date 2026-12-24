# Frontend endpoint contract

This is the authoritative list of HTTP endpoints the three Next.js applications
call, and which of them the API actually serves today. Source files in
`apps/*/lib/api/` reference this document.

All paths are relative to `NEXT_PUBLIC_API_URL` (default
`http://localhost:3001/v1`). No component holds a URL; every call goes through
a domain module in `lib/api/`.

## Conventions

- Money is `{ amount: string; currency: "PKR" }`. Amounts are whole rupees held
  as strings, never floats.
- Timestamps are ISO-8601 **UTC**. The frontend converts to `Asia/Karachi` for
  display only.
- Lists that can grow are `Paginated<T>`: `{ items, total, page, pageSize }`.
- Errors return a JSON body with a `message`; the client surfaces it verbatim.
- `401` clears the session and redirects to login. `404` and `501` are treated
  as "endpoint not implemented" by the development fallback (below).

## Development fallback

`withMockFallback` in each app's `lib/api/client.ts` substitutes sample data
**only** when `NEXT_PUBLIC_ENABLE_MOCKS=true` _and_ the call fails with 404/501
or a network error. A 400, 401, 403 or 500 is always rethrown. With the flag
off, a missing endpoint shows an error or an empty state — never plausible
fake data. Three calls deliberately have **no** fallback: authentication,
starting an Instagram OAuth flow, and starting a payment.

## Implemented today

| Method                | Path                                        | Notes                                                                                                                                                           |
| --------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST                  | `/auth/register`                            |                                                                                                                                                                 |
| POST                  | `/auth/login`                               | Sets the `access_token` cookie.                                                                                                                                 |
| POST                  | `/auth/refresh`                             |                                                                                                                                                                 |
| POST                  | `/auth/logout`                              |                                                                                                                                                                 |
| POST                  | `/auth/verify-email`                        |                                                                                                                                                                 |
| POST                  | `/auth/verify-phone`                        |                                                                                                                                                                 |
| POST                  | `/auth/resend-verification`                 |                                                                                                                                                                 |
| POST                  | `/auth/forgot-password`                     |                                                                                                                                                                 |
| POST                  | `/auth/reset-password`                      |                                                                                                                                                                 |
| GET                   | `/auth/me`                                  | Used by the seller portal middleware.                                                                                                                           |
| POST                  | `/seller/onboarding`                        |                                                                                                                                                                 |
| GET                   | `/seller/me`                                |                                                                                                                                                                 |
| PATCH                 | `/seller/store`                             | Store identity.                                                                                                                                                 |
| POST                  | `/seller/store/logo`                        | Multipart.                                                                                                                                                      |
| POST                  | `/seller/connect/account`                   | Creates the seller's Stripe connected account, or returns the existing one. No body: the store is taken from the session.                                       |
| POST                  | `/seller/connect/session`                   | Mints a short-lived client secret for embedded payout onboarding. Returns only the secret, never the account id.                                                |
| GET                   | `/seller/connect/status`                    | `{ connected, payable, requirementsDue }`. `payable` mirrors the Stripe transfers capability and is the only field that may promise a seller they will be paid. |
| GET                   | `/stores/:slug`                             | Public storefront by handle.                                                                                                                                    |
| GET                   | `/users/me`                                 |                                                                                                                                                                 |
| GET POST PATCH DELETE | `/users/me/contacts`, `/users/me/addresses` |                                                                                                                                                                 |
| GET                   | `/health`                                   |                                                                                                                                                                 |

### Onboarding, storefront configuration and assisted setup

All of these are implemented and enforced server-side. The frontend has no mock
fallback for any of them: a storefront configuration, an assistance request or
an access grant that does not exist on the server must never be shown, because
each one records a decision somebody actually made about their account.

| Method                | Path                                           | Notes                                                                    |
| --------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ |
| GET                   | `/onboarding`                                  | Resumable progress and `publishBlockers`. Authenticated, not role-gated. |
| PUT                   | `/onboarding`                                  | Autosave. Merges into what was saved before.                             |
| GET                   | `/storefront/config`                           | The draft and the published configuration. Accepts `onBehalfOf`.         |
| PUT                   | `/storefront/config/theme`                     | Draft only. Accepts `onBehalfOf`; needs `STORE_THEME_MANAGE`.            |
| PUT                   | `/storefront/config/homepage`                  | Draft only. Accepts `onBehalfOf`; needs `STORE_HOMEPAGE_MANAGE`.         |
| POST                  | `/storefront/config/publish`                   | **No `onBehalfOf`.** Publishing is the seller's own act.                 |
| POST                  | `/storefront/config/discard`                   | **No `onBehalfOf`.** Throws the draft away.                              |
| GET                   | `/storefront/public/:slug`                     | Public. Serves `published*` only; `null` when never published.           |
| POST                  | `/assistance`                                  | Seller asks for setup help. One open request at a time.                  |
| GET                   | `/assistance/mine`                             | Seller's own requests.                                                   |
| POST                  | `/assistance/mine/:id/cancel`                  |                                                                          |
| POST                  | `/assistance/mine/:id/approve`                 | Seller signs off on what was configured.                                 |
| GET                   | `/assistance`                                  | Admin queue. `ADMIN` only.                                               |
| PATCH                 | `/assistance/:id/status`                       | `ADMIN` only. Writes an audit entry.                                     |
| GET                   | `/delegation/mine`                             | Grants over the seller's own store.                                      |
| POST                  | `/delegation/mine/:id/approve`                 | Narrows to the intersection with what was requested.                     |
| POST                  | `/delegation/mine/:id/decline`                 |                                                                          |
| POST                  | `/delegation/mine/:id/revoke`                  | Takes effect on the admin's next request.                                |
| GET                   | `/delegation/mine/:id/activity`                | Audit trail the seller reads.                                            |
| POST                  | `/delegation/requests`                         | `ADMIN` asks a seller for named permissions. Grants nothing.             |
| GET                   | `/delegation/requests`                         | `ADMIN`'s own requests.                                                  |
| GET                   | `/delegation/requests/:sellerProfileId/active` | Whether this admin currently holds a grant.                              |
| GET POST PATCH DELETE | `/seller/catalogue`                            | Products with per-variant price and stock.                               |

There is deliberately no endpoint, and no permission, that exposes a seller's
credentials, payouts, settlements or customers to an administrator. Those are
not delegable, so they cannot be requested by mistake.

## Expected, not yet built

### Catalogue

| Method | Path                         | Returns                                                                                                        |
| ------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| GET    | `/products`                  | `Paginated<ProductCard>`; query: `q`, `category`, `store`, `minPrice`, `maxPrice`, `sort`, `page`, `pageSize`. |
| GET    | `/products/trending`         | `ProductCard[]`; query: `limit`.                                                                               |
| GET    | `/products/:slug`            | `ProductDetail`.                                                                                               |
| GET    | `/products/:slug/related`    | `ProductCard[]`.                                                                                               |
| GET    | `/categories`                | `Category[]`.                                                                                                  |
| GET    | `/stores`                    | `Paginated<StoreCard>`.                                                                                        |
| GET    | `/stores/:username/products` | `Paginated<ProductCard>`.                                                                                      |

Prices and stock in these responses are authoritative. The client never
recomputes them.

### Checkout and orders

| Method | Path                               | Returns                                                                                                                                                                                                                                                                                                                         |
| ------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/checkout/quote`                  | `OrderTotals`. Server re-prices every line from the cart; the amounts the client holds are display-only.                                                                                                                                                                                                                        |
| POST   | `/orders`                          | `OrderDetail`. One seller per order in the MVP. Creates immutable item snapshots.                                                                                                                                                                                                                                               |
| GET    | `/orders`                          | `Paginated<OrderSummary>` for the signed-in customer.                                                                                                                                                                                                                                                                           |
| GET    | `/orders/:reference`               | `OrderDetail` with timeline.                                                                                                                                                                                                                                                                                                    |
| POST   | `/payments/orders/:orderId/intent` | Starts online payment for one of the caller's own orders. Takes no amount: the price comes from the order row. Refuses COD, cancelled and already-paid orders. Returns the provider reference and a `clientAction`, never a server secret.                                                                                      |
| POST   | `/payments/webhook/:provider`      | The provider's callback. No session; authenticated by its signature over the raw bytes. Answers 200 once recorded, duplicates included, so the provider stops retrying. A bad signature is the only 4xx.                                                                                                                        |
| POST   | `/payments/reconcile`              | Settles payments whose webhook never arrived, by re-reading the provider. Each seller's charge settles against its own share, never the order total. No session: for a scheduler, authenticated by the `x-reconcile-key` header against `PAYMENT_RECONCILE_KEY`. Absent that variable the route 404s rather than standing open. |
| POST   | `/payments/session`                | `{ redirectUrl }` or a provider handle.                                                                                                                                                                                                                                                                                         |
| GET    | `/payments/:id`                    | Verified payment outcome. **A redirect back to the app is not proof of payment** — only this response is.                                                                                                                                                                                                                       |

No payment provider is integrated, so the online method is rendered disabled
with that reason. Cash on delivery is the only enabled method.

### Seller portal

| Method           | Path                               | Returns                                                                                                                                                                                                                                    |
| ---------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET POST         | `/seller/products`                 | List and create.                                                                                                                                                                                                                           |
| GET PATCH DELETE | `/seller/products/:id`             |                                                                                                                                                                                                                                            |
| PATCH            | `/seller/store/appearance`         | `StoreAppearance`.                                                                                                                                                                                                                         |
| PATCH            | `/seller/store/business`           | Contact, delivery and policies.                                                                                                                                                                                                            |
| POST             | `/seller/store/publish`            | `{ published: boolean }`.                                                                                                                                                                                                                  |
| POST             | `/seller/store/:kind`              | Multipart upload, field `file`, 5 MB cap, seller role required. `logo` persists to `Store.logoUrl` (filed under `store-logos`); `cover` persists to `Store.coverImageUrl` (filed under `store-covers`). Both return the full seller store. |
| GET              | `/seller/orders`                   | `Paginated<OrderSummary>`.                                                                                                                                                                                                                 |
| GET              | `/seller/orders/:reference`        | `OrderDetail`.                                                                                                                                                                                                                             |
| PATCH            | `/seller/orders/:reference/status` | Status transition; `DISPATCHED` carries courier and tracking. The server, not the client, decides which transitions are legal.                                                                                                             |
| GET              | `/seller/customers`                | `Paginated<SellerCustomer>`.                                                                                                                                                                                                               |
| GET              | `/seller/customers/:id`            | `SellerCustomerDetail`.                                                                                                                                                                                                                    |

Customer scoping is a **server** responsibility. The frontend cannot filter
another seller's customers out, and must never be relied on to.

### Instagram

Implemented, over the Instagram API with **Unified Login** — the only setup a
newly created Meta app can configure, and the one Meta recommends. See
`docs/architecture/integration-architecture.md` for what that changed.

| Method | Path                             | Returns                                                                                                                                                       |
| ------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/instagram/connection`          | `InstagramConnection`. Reports `NOT_CONNECTED` with a reason when the server has no Meta credentials — never a fabricated connection.                         |
| POST   | `/instagram/connect`             | `{ authorizationUrl }` — the server builds it, so no Meta secret ever reaches the browser. Not delegable: only the seller may grant access.                   |
| GET    | `/instagram/callback`            | Meta's redirect target. Unauthenticated by necessity; the server-minted `state` proves which store the redirect belongs to. Redirects back.                   |
| DELETE | `/instagram/connection`          | `{ success: true }`. Curated content stays — disconnecting must not silently empty a live profile.                                                            |
| POST   | `/instagram/sync`                | `InstagramSyncResult`. Pulls recent photo posts into the content library as **pending**; a sync never publishes anything to a storefront.                     |
| GET    | `/instagram/posts`               | `InstagramPost[]`. Captions and pictures only: a post carries no reliable price, stock or variants, and those fields are absent from the type.                |
| POST   | `/instagram/import`              | Creates drafts from Instagram media ids. The seller supplies price and stock before anything can be published.                                                |
| GET    | `/instagram/profile`             | `InstagramProfileState` — the connection plus whatever profile was last imported, or `null` before the first read.                                            |
| POST   | `/instagram/profile/sync`        | `InstagramProfileImport`. Re-reads the profile from Meta. Changes nothing public: the seller's opt-in choices carry over untouched.                           |
| PATCH  | `/instagram/profile/preferences` | `{ useBiography?, usePicture? }` → `InstagramProfileImport`. Refuses opting into a field Meta did not return, rather than storing a switch that does nothing. |

Access tokens stay on the server. They are encrypted at rest with
`CREDENTIAL_ENCRYPTION_KEY` (AES-256-GCM), and the frontend never receives,
stores or logs one. With no key configured the API refuses to connect an
account rather than storing a token in plaintext.

Media is **mirrored**, not linked. Instagram's CDN URLs are signed and carry an
expiry, so a stored `scontent…cdninstagram.com` link is a picture that breaks
within days. Every synced image is copied into our own storage and the stored
`url` is always ours.

**Profile import is opt-in, per field, and never overwrites the seller's own
branding.** What Meta returns is written to `store_instagram_profiles`, a table
of its own — the store's `name`, `bio` and `logoUrl` are not touched by any
code path in the import. A public page shows an imported bio or photo only
where the seller switched it on, and switching it off restores their own text
immediately, because their own text was never replaced.

Profile fields come from Meta's IG User node on `graph.facebook.com`:
`id`, `username`, `name`, `biography`, `profile_picture_url`,
`followers_count`, `follows_count`, `media_count`. `biography` is documented
here with a worked example, so it is read in the same request as the rest.
**`account_type` does not exist on this node** and is never requested or
reported as withheld. None of this has been verified against a live authorized
account — no Meta app is configured on this server yet.

The profile photo is **mirrored like any other media**, into the
`instagram-profile` namespace, through the same host, content-type and size
checks. Meta's own URL is never persisted.

Follower counts, the account type and Instagram's display name are imported for
the seller to look at in the portal. `PublicStore.instagramProfile` carries only
`username`, `biography` and `pictureUrl` — none of the rest is published.

**Photos only.** Videos and reels are not brought in, and `thumbnail_url` is
not even requested — a video's still frame is not the seller's photography. A
video post comes back in `skipped` with that reason rather than disappearing, so
"checked N posts" stays truthful. A carousel that mixes photos and video is
brought in on its photos.

### Followers

| Method | Path                      | Returns                                                                                                         |
| ------ | ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| GET    | `/stores/:slug/followers` | `{ followerCount }`. **Public** — a creator page renders for signed-out visitors, who should still see it.      |
| GET    | `/stores/:slug/follow`    | `{ following, followerCount }` — whether _this_ customer follows the store, plus the count. Requires a session. |
| POST   | `/stores/:slug/follow`    | Same shape. Idempotent: a second tap changes nothing rather than erroring.                                      |
| DELETE | `/stores/:slug/follow`    | Same shape. Also idempotent.                                                                                    |
| GET    | `/me/following`           | `FollowedStore[]`, most recently followed first, with each store's visible-post count.                          |
| GET    | `/seller/audience`        | `{ followerCount }` — the seller's own count, and nothing else about who follows them.                          |

The count is `count(*)` over the follow rows on every read. There is no stored
total to drift, and no path that reports a figure nobody produced. An inactive
store cannot be followed.

Following is **not** the wishlist's saved stores: that lives in the browser and
is private to the device. Following is account-level and counts toward what the
seller sees.

### Store content

The seller's content library — the posts on their public profile. Content is
not catalogue: a post holds pictures and words and links to products the seller
has tagged. Prices are read from those products at request time and never
copied onto a post.

| Method | Path                                | Returns                                                                                                       |
| ------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| GET    | `/seller/content`                   | `StoreContentLibrary` — posts plus counts, including how many visible posts have nothing tagged.              |
| GET    | `/seller/content/:id`               | `StoreContentPost`.                                                                                           |
| PATCH  | `/seller/content/:id`               | Headline, caption and visibility. Clearing the caption falls back to Instagram's own wording, not to nothing. |
| PUT    | `/seller/content/:id/products`      | Replaces the tagged set, in order. An id from another store is rejected, never silently dropped.              |
| POST   | `/seller/content/visibility`        | `{ updated }` — bulk show or hide.                                                                            |
| POST   | `/seller/content/order`             | `{ updated }` — the manual order of the profile grid.                                                         |
| POST   | `/seller/content/drafts`            | Turns posts into unpublished drafts. Requires `PRODUCT_CREATE`, because it writes to the catalogue.           |
| DELETE | `/seller/content/:id`               | 204. Mirrored files are left in place: a product image or an order snapshot may point at the same file.       |
| GET    | `/stores/:username/content`         | `PublicContentPost[]`. Visible posts only, and only tags for products that are actually purchasable.          |
| GET    | `/stores/:username/content/:postId` | One `PublicContentPost`, for its own shareable page. A hidden post is a 404, not an empty shell.              |

Seller endpoints accept `onBehalfOf` under a `STORE_CONTENT_MANAGE` grant.
Connecting and disconnecting Instagram deliberately do not — handing over
credentials is the seller's own act.

A cross-creator feed ordered by who the buyer follows is **not** here — that is
another developer's branch. A working implementation is parked on
`backup/feed-follow-preference` in case it is needed as a patch.

### Creators

A seller read identity-first. The storefront answers "what can I buy here?";
these answer "who is this, and what have they made?".

| Method | Path                  | Returns                                                                                                      |
| ------ | --------------------- | ------------------------------------------------------------------------------------------------------------ |
| GET    | `/creators`           | `CreatorSummary[]`; query: `limit` (max 24), `exclude`. Creators who actually have posts, newest first.      |
| GET    | `/creators/:username` | `CreatorProfile` — identity plus three counted figures: posts on the profile, followers, published products. |

Both are public and unauthenticated. Whether the viewer follows a creator comes
from the follow endpoints, so a signed-out visitor is never asked to
authenticate to read a public page.

There is deliberately no view count, like count or engagement rate in
`CreatorProfile`. This platform records none of them, so no field exists that
could be filled with a plausible number. `/creators` is ordered by join date,
not by a score — nothing here is ranked or personalised, and the UI calls it
"Other sellers", never "Suggested for you".

### Administration

None of these exist. Every one must be restricted to the ADMIN role
server-side; running the admin app on a separate port is not access control.

| Method   | Path                              | Returns                                                                   |
| -------- | --------------------------------- | ------------------------------------------------------------------------- |
| GET      | `/admin/sellers`                  | `AdminSeller[]`; query: `q`, `verification`.                              |
| PATCH    | `/admin/sellers/:id/verification` | Suspension must also unpublish the storefront.                            |
| GET      | `/admin/moderation`               | `ModerationItem[]`; query: `kind`.                                        |
| PATCH    | `/admin/moderation/:id`           | `{ decision, reason }`.                                                   |
| GET POST | `/admin/categories`               |                                                                           |
| DELETE   | `/admin/categories/:id`           |                                                                           |
| GET      | `/admin/orders`                   | Read-only platform view.                                                  |
| GET      | `/admin/disputes`                 |                                                                           |
| POST     | `/admin/disputes/:id/resolve`     | `{ outcome, note }`. A refund is only real once the provider confirms it. |

Platform configuration (commission, fees, provider keys) has no endpoint yet,
so the configuration page is read-only and states what is unset rather than
showing an invented rate.
