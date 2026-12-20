# Frontend architecture

All customer, seller and admin applications use Next.js App Router. UI shells are independently deployable and consume shared packages. Shared UI primitives are in `@marketplace/ui`; visual constants come from `@marketplace/design-tokens`.

Applications must use server-side trust boundaries, accessible components and responsive layouts. Frontend state must not determine prices, stock or payment status.

## Applications

| App                         | Package               | Port | Audience      |
| --------------------------- | --------------------- | ---- | ------------- |
| Marketplace and storefronts | `@marketplace/web`    | 3000 | Customers     |
| Seller portal               | `@marketplace/seller` | 3002 | Sellers       |
| Administration              | `@marketplace/admin`  | 3003 | Platform team |

Storefronts are routes of the marketplace app (`/store/[username]`), not an
application per seller. Admin navigation is deliberately separate from seller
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

A storefront's appearance is data (`StoreAppearance`: preset, two brand
colours, font, layout, grid columns), not code. `lib/storefront/theme.ts`
compiles it into `--store-*` custom properties; storefront components consume
those variables with transitions, so changing a colour or font in the seller's
settings **animates** the live preview instead of reloading it. Text colour
against a brand colour is chosen with the WCAG relative-luminance formula, so a
pale accent never produces unreadable text.

The same engine is used by the storefront itself and by the settings preview,
so what a seller previews is what customers see.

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
