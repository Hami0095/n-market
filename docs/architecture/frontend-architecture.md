# Frontend architecture

All customer, seller and admin applications use Next.js App Router. UI shells are independently deployable and consume shared packages. Shared UI primitives are in `@marketplace/ui`; visual constants come from `@marketplace/design-tokens`.

Applications must use server-side trust boundaries, accessible components and responsive layouts. Frontend state must not determine prices, stock or payment status.

## Applications

| App                         | Package               | Port | Audience      |
| --------------------------- | --------------------- | ---- | ------------- |
| Marketplace and storefronts | `@marketplace/web`    | 3000 | Customers     |
| Seller portal               | `@marketplace/seller` | 3002 | Sellers       |
| Administration              | `@marketplace/admin`  | 3003 | Platform team |

Creator pages are routes of the marketplace app (`/creator/[username]`), not an
application per seller. One seller has one public page: identity, posts and
catalogue together. `/store/[username]` is a permanent redirect kept only so
handles already shared in an Instagram bio keep working. Admin navigation is deliberately separate from seller
navigation: different people, different authority, and the two must never look
interchangeable.

## Design system

`@marketplace/design-tokens` holds the palette, the motion configuration and
the store theme presets as plain data. `@marketplace/ui` turns them into a
single Tailwind v4 theme (`@marketplace/ui/styles/theme.css`) that every app
imports, plus the shadcn-style primitives built on Radix. An app defines no
colours, type scale or animation values of its own.

Motion values live in exactly one place (`motion/variants.ts`, derived from
`motionConfig`). Variants are shared rather than re-declared per component, so
a page transition, a drawer and a dropdown cannot drift apart. `MotionConfig`
runs with `reducedMotion="user"` and the theme neutralises durations under
`prefers-reduced-motion`. Page transitions are entry-only: the App Router
cannot reliably run an exit animation, and faking one interferes with browser
back and forward navigation.

## Storefront theme engine

A storefront's appearance is data, not code. `StorefrontThemeConfig` (preset,
font, four brand colours, header style, product-card style, button style, grid
density, columns) and `StorefrontHomepageConfig` (an ordered list of sections,
each enabled or not) are validated JSON. `packages/ui/src/storefront/` compiles
them into `--store-*` custom properties and renders them.

Five presets — Minimal/Luxury, Fashion/Editorial, Streetwear/Bold,
Modern/Colorful, Clean/Tech — differ in layout structure, not only colour:
header composition, product-card treatment, grid rhythm, radii, type scale and
section spacing all change. One shared engine renders all five, and a storefront
ships no CSS or JavaScript for the four presets it is not using.

Typography is independent of the preset. Every store starts on the
marketplace-wide default (a system sans in the familiar social-app idiom, no
proprietary font copied), and changing a preset never changes the font.

Nothing in this engine executes seller-provided HTML, CSS or JavaScript. There
is no field anywhere in the configuration that accepts markup; image addresses
are restricted to `/uploads/` or `https://`, and call-to-action links to
internal paths. Configuration is validated on the way in and parsed again on the
way out, so a row written by an older version — or edited by hand — falls back
to defaults rather than reaching a page.

### Draft and published

`StorefrontConfig` is stored twice per store: a draft the seller edits and a
published copy customers read. `GET /storefront/public/:slug` reads the
published copy only, so work in progress is never public, and publishing copies
configuration alone — products, variants, inventory and orders are not touched,
so switching theme cannot disturb commerce data.

The editing surface (`StorefrontDesigner`) is shared by the seller portal and
by an administrator working with the seller's permission, so there is one
editor rather than two that can drift.

### Delegated access

An administrator can configure a seller's storefront only under a grant the
seller approved: named permissions, an expiry, and immediate revocation. This is
not impersonation — the administrator stays themselves, the server re-checks the
grant on every protected call, each change is written to an audit trail the
seller reads, and the admin portal shows a banner that cannot be dismissed.
Publishing is not delegable at all: the publish endpoint does not accept
`onBehalfOf`.

## API layer

Components never call `fetch` and never hold a URL. Each app has
`lib/api/<domain>.ts` over a thin client that reads
`NEXT_PUBLIC_API_URL`. `docs/api/frontend-endpoints.md` is the authoritative
list of which endpoints exist and which are expected.

Sample data is development scaffolding, enabled only by
`NEXT_PUBLIC_ENABLE_MOCKS=true` and only substituted for a 404/501 or a
network failure — so a genuine outage surfaces as an error rather than as
plausible-looking fake data. Authentication, Instagram OAuth and payment have
no fallback at all: there is no honest way to fake them.

## Trust boundaries

- Checkout totals come from `POST /checkout/quote`. The cart's subtotal is
  display-only and is never sent to the server as a price.
- Payment is confirmed only by reading the outcome back from our server, which
  verifies it with the provider. A redirect back to the app proves nothing.
- Order items are immutable snapshots; the frontend renders the snapshot and
  never re-reads the live product.
- Instagram access tokens stay on the server. The browser receives an
  authorization URL, never a token.
- Seller data scoping (customers, orders, products) is enforced server-side.
- Delegated admin access is authorised server-side in one place
  (`StoreAccessService`), against a fresh read of the grant. A seller's
  credentials, payouts, settlements and customers are not delegable, so no
  permission exists that could reach them.
