# Memory map

Where everything lives, what to read before you touch it, and the rules that are
not negotiable. Written for anyone — human or agent — arriving at this
repository for the first time.

Start here, then read [`CLAUDE.md`](../CLAUDE.md) for the working rules and
[`AGENTS.md`](../AGENTS.md) if you are an AI coding agent.

---

## What this is

A social-commerce marketplace for Pakistan: sellers who already trade on
Instagram get a real storefront, a catalogue, orders and payments. A
pnpm/Turborepo monorepo with three Next.js applications and one NestJS modular
monolith. PostgreSQL is authoritative; Redis is cache and jobs only.

## The shape of the repository

| Path                     | What it is                                                             | Port |
| ------------------------ | ---------------------------------------------------------------------- | ---- |
| `apps/api`               | NestJS modular monolith, routes under `/v1`                            | 3001 |
| `apps/marketplace`       | Customer marketplace and public storefronts                            | 3000 |
| `apps/seller-portal`     | Seller's working tool                                                  | 3002 |
| `apps/admin-portal`      | Platform administration                                                | 3003 |
| `packages/ui`            | Design system and the storefront theme engine                          | —    |
| `packages/types`         | Shared types. No runtime code                                          | —    |
| `packages/validation`    | Zod schemas and storefront defaults, shared by the API and the clients | —    |
| `packages/api-client`    | The HTTP client, including token refresh                               | —    |
| `packages/design-tokens` | Colour, type and spacing primitives                                    | —    |
| `packages/config`        | Shared TypeScript, ESLint and Prettier config                          | —    |
| `infrastructure/docker`  | Local PostgreSQL and Redis                                             | —    |

## Where to look for a given task

| You want to…                              | Read first                                                                            | Then work in                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Add or change an API module               | `docs/architecture/module-boundaries.md`, `docs/architecture/backend-architecture.md` | `apps/api/src/modules/<module>/`                            |
| Change the database                       | `docs/database/schema-conventions.md`, `docs/database/migration-policy.md`            | `apps/api/prisma/schema.prisma` + a new migration           |
| Add a screen                              | `docs/architecture/frontend-architecture.md`                                          | the app's `app/` and `components/`                          |
| Call an endpoint from the frontend        | `docs/api/frontend-endpoints.md`                                                      | the app's `lib/api/<domain>.ts`                             |
| Change a shared type or schema            | `CONTRIBUTING.md` → Parallel development                                              | `packages/types`, `packages/validation`, and every consumer |
| Change how a storefront looks             | `docs/architecture/frontend-architecture.md` → Storefront theme engine                | `packages/ui/src/storefront/`                               |
| Refresh the seller-portal experience      | `docs/workflows/seller-portal-creator-experience.md`                                  | `apps/seller-portal/`                                       |
| Touch Instagram or store content          | `docs/architecture/integration-architecture.md` → Instagram                           | `modules/instagram/`, `modules/content/`                    |
| Touch delegated admin access              | this file → Invariants, and `apps/api/src/modules/delegation/`                        | `delegation/`, `storefront/`, never the UI alone            |
| Understand a business flow                | `docs/workflows/`                                                                     | —                                                           |
| Understand why something is the way it is | `docs/decisions/`                                                                     | —                                                           |
| Get running locally                       | `docs/onboarding/getting-started.md`, `local-development.md`                          | —                                                           |
| Debug a local problem                     | `docs/onboarding/troubleshooting.md`                                                  | —                                                           |

## The API, module by module

Routes live under `/v1`. Each module keeps its internals private and exposes
application services or domain events — never its repositories.

**Identity and access** — `auth`, `identity`, `users`. `AccessTokenGuard` reads
roles from the database on every request, not from JWT claims, so a role change
takes effect immediately with no re-login. `RolesGuard` enforces `@Roles(...)`.

**Selling** — `sellers` (profile and store), `onboarding` (resumable progress),
`storefront` (theme and homepage configuration), `catalog` (products, variants,
per-variant price and stock), `categories`, `stores` (public reads),
`instagram` (connection, OAuth and post sync), `content` (the content library),
`creators` (the public, identity-first profile), `follows` (customers following
a store).

**Audience** — `follows`. The follower count is counted from the follow rows on
every read, never cached. A seller sees a count and nothing else: no follower
list, no growth series, because the portal is a working tool and a seller
cannot act on either.

**Assisted setup** — `assistance` (requests from sellers) and `delegation`
(temporary, seller-approved admin access). `delegation/store-access.service.ts`
is where owner access and delegated access converge; every protected storefront
and catalogue operation resolves through it.

**Buying** — `cart`, `checkout`, `orders`, `payments`, `refunds`, `fulfilment`,
`inventory`, `coupons`, `reviews`, `search`.

**Platform** — `admin`, `commissions`, `settlements`, `notifications`,
`analytics`.

**Shared** — `common/auth`, `common/validation`, `common/health`,
`infrastructure/prisma`, `infrastructure/providers` (external services behind
interfaces).

## Invariants

These are not style preferences. Breaking one is a defect, and several of them
are the only thing standing between a seller and somebody else's authority over
their shop.

### Money and stock

- Prices and stock are never trusted from the frontend. The server quotes the
  total and the server verifies payment with the provider; a redirect back to
  the application proves nothing.
- Order items are immutable snapshots. Render the snapshot, never re-read the
  live product.
- Critical commerce operations run in a database transaction.
- Redis is never the authority on inventory.

### Delegated admin access

- A grant does nothing until the seller approves it.
- Approval can narrow what was requested, never widen it. The server intersects
  the sets again on every call.
- Every grant expires, and an expired grant is refused even if nothing has got
  round to marking it expired.
- Revocation takes effect on the next request. Nothing is cached.
- Every delegated action is audited under the administrator's own user id.
- Publishing a storefront is not delegable. The publish endpoint does not
  accept `onBehalfOf`.
- There is no permission, and no endpoint, for credentials, payouts,
  settlements or customer records. They cannot be requested by mistake because
  they do not exist as options.
- This is not impersonation. An administrator acting under a grant is still
  themselves.

### Storefront configuration

- Draft and published are stored separately. The public route serves the
  published copy only.
- Publishing copies configuration alone. Products, variants, inventory and
  orders are untouched, so changing theme cannot disturb commerce data.
- Configuration is validated JSON, parsed on the way in and on the way out. A
  row written by an older version, or edited by hand, falls back to defaults
  rather than reaching a page.
- No field accepts HTML, CSS or JavaScript. Images are restricted to
  `/uploads/` or `https://`; links to internal paths.
- Typography is independent of the theme preset and never changes with it.

### Secrets

- Instagram access tokens and payment secrets never appear in frontend code or
  in logs. The browser receives an authorization URL, never a token.
- Instagram tokens are encrypted at rest (AES-256-GCM,
  `CREDENTIAL_ENCRYPTION_KEY`). With no key, the API refuses to connect an
  account rather than storing one in plaintext.

### Honesty

- Never claim a feature works before it is connected. If an endpoint does not
  exist, the UI says so; it does not show plausible-looking fake data in its
  place. `docs/api/frontend-endpoints.md` records which endpoints are real.
- Sample data is development scaffolding only: enabled by
  `NEXT_PUBLIC_ENABLE_MOCKS=true`, substituted only for a 404, a 501 or a
  network failure, and never for authentication, Instagram OAuth or payment.
- There is no Instagram provider that fakes a connection. Without Meta
  credentials every call fails with the reason, because a seller acting on a
  false "connected" badge would curate a storefront nothing updates.
- Importing Instagram posts never publishes anything. Synced posts land as
  `PENDING`; what a customer sees changes only when the seller says so.
- Photos only. There is no `VIDEO` content kind; video posts are skipped with a
  reason rather than mirrored as a still frame and presented as the seller's
  photography.
- Follower counts are counted, never cached and never invented. A store with no
  followers reports zero.
- Nothing is ranked or personalised. "Other sellers" is ordered by join date
  and is never labelled "Suggested for you", because no recommendation exists to
  back that claim.

## Frontend conventions

- Components never call `fetch` and never hold a URL. Each app has
  `lib/api/<domain>.ts` over a client that reads `NEXT_PUBLIC_API_URL`.
- Mobile-first and accessible. Restrained motion: no entrance animations on
  navigation, overlays around 120–180ms, and `prefers-reduced-motion`
  respected via `MotionConfig reducedMotion="user"`.
- Animation values come from `packages/ui/src/motion/variants.ts`. Do not
  define slightly different ones per screen.
- Radix primitives are composed with `asChild`. Never wrap a Radix node in
  `motion.create()` — `onAnimationStart` collides.
- Admin navigation stays separate from seller navigation. The two apps serve
  different people with different authority and must not look interchangeable.
- There is no analytics dashboard, by decision. The seller portal is a working
  tool.

## Database

- PostgreSQL is authoritative. Timestamps are persisted in UTC.
- Every schema change is a Prisma migration. Never edit an applied migration.
- Product price lives on `ProductVariant`, not on `Product`. Stock lives in
  `Inventory`.
- `AuditLog` records who did what: `actorId`, `action`, `entityType`,
  `entityId`, `metadata`.
- See `docs/database/erd.md` for the relationships.

## Working agreements

Branches: `main` is stable, `develop` integrates, work happens on
`feature/*`, `fix/*` or `docs/*`. Protected branches change only through
reviewed pull requests.

Before opening a pull request, run all of:

```
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm db:validate
pnpm build
```

Add focused tests for business behaviour, and update the documentation that an
architectural change makes stale. Never bypass authentication or fabricate a
permission to make a test pass.

## A warning about the dev server

`pnpm build` writes into the same `.next` directory a running `next dev` is
reading, which breaks the dev server with `Cannot find module './283.js'`. Stop
the dev server before a full build, or build only the packages that are not
being served.

## Instagram and store content

A seller who already sells on Instagram should not retype their work. They
connect the account, their posts come across, and they choose what goes on
their profile and what each post sells.

- `modules/instagram` owns the connection: OAuth (single-use `state` rows, not
  cookies), token encryption, the profile import, and the sync that pulls posts
  in. There is no token refresh — see below.
- `modules/content` owns the library: visibility, captions, product tagging,
  the public feed, and turning posts into unpublished drafts.
- `apps/seller-portal/app/content` is the screen; `storefront-content.tsx` in
  the marketplace is the customer-facing feed.

Two things are easy to get wrong here.

**Instagram CDN URLs expire.** They are signed and carry an `oe=` expiry, so a
stored `scontent…cdninstagram.com` link is a picture that breaks within days.
Every synced image is copied into our own storage; `StoreContentImage.url` is
always ours.

**Unified Login, after starting somewhere else.** The integration first spoke
Instagram API with Instagram Login and could not stay there: Meta states that
newly created apps cannot set up that API at all. Facebook Login was the other
option and requires the seller's account to be linked to a Facebook Page, which
many small sellers do not have. So it is **Unified Login**: the Meta app ID and
secret plus a login configuration, host `graph.facebook.com`, permissions from
the dashboard rather than a `scope`, and no refresh — an expiring token asks the
seller to connect again rather than being renewed behind their back. The catch
that bites first: `/me` is a business integration system user with no profile
and no media, so every read resolves the account through
`/me/assigned_instagram_accounts` and addresses it by id.

**Nothing Instagram has been run against a real Meta app.** Every field fact in
the provider comes from Meta's documentation. The remaining setup — a business
portfolio owning the app, a configuration with the "Instagram Login Compatible"
label, an HTTPS redirect URL, an accepted Instagram Tester invitation — is
listed in `docs/architecture/integration-architecture.md`.

**An import never overwrites what the seller wrote.** Imported profile data
lives in `store_instagram_profiles`; `stores.name`, `stores.bio` and
`stores.logoUrl` are the seller's own and no import path writes them. Showing an
imported bio or photo in public is a per-field opt-in that defaults to off and
is applied where the page renders, so turning it off restores their words with
nothing to put back.

**Content is not catalogue.** A post holds pictures and words. It has no price
and no stock, and the code must not invent them: a draft made from a post comes
out unpublished, without a variant, for the seller to finish.

**Following is not saving.** The wishlist's "saved stores" live in the browser
and are private to the device. Following is a `StoreFollow` row, account-level,
and is what the seller's audience count is made of. Both exist on the creator
page's header, side by side, labelled so a customer can tell them apart.

**One follow table, after two were built.** `StoreFollower` here and
`StoreFollow` on the catalogue branch modelled the same relationship. The
second is the one kept; `20261222010000_drop_duplicate_store_followers` copies
any rows across and drops the first, because the first had already been applied
in a shared environment and an applied migration is not rewritten. The service
that survived is the catalogue branch's, extended with the two reads its own
surface did not need: the public follower count, and the seller's audience.

**What following is for.** Ordering the buyer's feed by who they follow is
another developer's branch, not this one — `followedStoreIds` on the surviving
service is theirs to build on. A working implementation is parked on
`backup/feed-follow-preference` in case it is needed as a patch.

**One surface per seller.** The creator is the store — one `Store` row backs
both — so there is one public page, `/creator/<handle>`: the seller's theme,
their identity (avatar, bio, verified mark, the three counts, follow), their
posts, and their catalogue. Each post also has its own page at
`/creator/<handle>/posts/<id>`, so a post has a URL worth sending.

This replaced an earlier split where `/store/<handle>` was the shop and
`/creator/<handle>` the person. Two pages for one record meant two mastheads,
two post presentations and a "visit the shop" link between them. `/store/<handle>`
is now a permanent redirect, kept because handles are already in Instagram bios.

The themed path and the plain path both survive the merge: a seller with a
PUBLISHED storefront configuration still renders through the theme engine, and
one who has never published still gets a working page. On the themed path the
identity strip carries only what `StoreHeader` has no place for — the verified
mark, the counts and the follow action — rather than repeating the logo and
name above it.
