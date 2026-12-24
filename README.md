# Marketplace Monorepo

A production-minded foundation for a multi-vendor e-commerce marketplace targeting Pakistan. It is not a complete commerce implementation.

## Applications

| App                  | Package               | Local URL                |
| -------------------- | --------------------- | ------------------------ |
| Customer marketplace | `@marketplace/web`    | http://localhost:3000    |
| Seller portal        | `@marketplace/seller` | http://localhost:3002    |
| Admin portal         | `@marketplace/admin`  | http://localhost:3003    |
| NestJS API           | `@marketplace/api`    | http://localhost:3001/v1 |

## Architecture

The frontends are separate Next.js applications. They share UI and contract packages and call a single NestJS modular monolith. PostgreSQL owns durable business data; Redis supports cache and job workloads, not inventory authority. External providers are reached through backend adapters.

```mermaid
flowchart LR
  subgraph Apps["Next.js applications"]
    Marketplace["Customer marketplace"]
    Seller["Seller portal"]
    Admin["Admin portal"]
  end

  subgraph Shared["Shared workspace packages"]
    UI["@marketplace/ui"]
    Types["@marketplace/types"]
    Validation["@marketplace/validation"]
    Client["@marketplace/api-client"]
    Tokens["@marketplace/design-tokens"]
  end

  subgraph Backend["NestJS modular monolith"]
    API["REST API /v1"]
    Domains["Business modules<br/>auth · users · sellers · catalog · inventory · orders · payments · notifications"]
    Providers["Provider interfaces and adapters<br/>Instagram · storage · email · payments"]
    API --> Domains
    Domains --> Providers
  end

  subgraph Data["Infrastructure"]
    PostgreSQL[("PostgreSQL<br/>source of truth")]
    Redis[("Redis<br/>cache and queues")]
    Workers["BullMQ workers"]
  end

  Marketplace --> UI
  Seller --> UI
  Admin --> UI
  Marketplace --> Types
  Seller --> Types
  Admin --> Types
  Marketplace --> Validation
  Seller --> Validation
  Admin --> Validation
  Marketplace --> Tokens
  Seller --> Tokens
  Admin --> Tokens
  Marketplace --> Client
  Seller --> Client
  Admin --> Client
  Client --> API
  Domains --> PostgreSQL
  Domains --> Redis
  Redis --> Workers
  Workers --> Domains
  Providers -. "external services" .-> Meta["Meta Instagram API"]
  Providers -. "external services" .-> Storage["Supabase Storage"]
  Providers -. "external services" .-> Email["Email provider"]
  Providers -. "external services" .-> Payments["Payment gateway"]
```

### Database relationships

The following ER diagram highlights the core foreign-key relationships in the initial Prisma schema. The financial ledger, settlement, commission and notification tables are also included in the table catalog below; some of their IDs are currently scalar references without Prisma relations.

```mermaid
erDiagram
  users ||--o{ user_contacts : has
  users ||--o{ user_addresses : has
  users ||--o{ sessions : owns
  users ||--o{ identity_tokens : receives
  user_contacts o|--o{ identity_tokens : verifies
  users ||--o| seller_profiles : may_have
  users ||--o{ carts : owns
  users ||--o{ orders : places
  users ||--o{ wishlists : owns

  seller_profiles ||--o{ stores : operates
  stores ||--o{ instagram_accounts : connects
  stores ||--o{ products : lists
  stores ||--o{ product_variants : owns

  categories o|--o{ categories : parent_of
  categories o|--o{ products : classifies
  products ||--o{ product_variants : has
  products ||--o{ product_images : displays
  product_variants ||--o| inventory : tracks
  product_variants ||--o{ inventory_reservations : reserves
  product_variants ||--o{ inventory_movements : records

  carts ||--o{ cart_items : contains
  products ||--o{ cart_items : selected_as
  product_variants ||--o{ cart_items : selected_variant
  wishlists ||--o{ wishlist_items : contains
  products ||--o{ wishlist_items : saved_product

  orders ||--o{ seller_orders : splits_into
  orders ||--o{ order_items : snapshots
  product_variants ||--o{ order_items : purchased_variant
  orders ||--o{ payments : payable_by
  payments ||--o{ payment_transactions : records
  payments ||--o{ refunds : may_refund
  seller_orders ||--o| shipments : fulfilled_by
  shipments ||--o{ shipment_events : tracks
```

### Database table design

The implemented schema is in [`apps/api/prisma/schema.prisma`](./apps/api/prisma/schema.prisma). All primary keys are UUIDs; timestamps use UTC `TIMESTAMPTZ`; money uses `DECIMAL(12,2)`; flexible variant and snapshot data uses JSON.

| Domain                     | Tables and key design                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity                   | `users` — customer/seller roles, account status and password hash; `user_contacts` — normalized globally unique email/phone with independent verification; `user_addresses` — Pakistan address fields; `sessions` — hashed, rotating refresh token with expiry and revocation; `identity_tokens` — hashed, expiring verification/reset challenges. A partial unique index allows one primary contact per user/type and one default address per user. |
| Sellers                    | `seller_profiles` — one profile per user; `stores` — seller-owned branded stores and unique slug; `instagram_accounts` — store connection, Instagram ID and backend-only encrypted token.                                                                                                                                                                                                                                                            |
| Catalogue                  | `categories` — hierarchical unique slugs; `products` — store-owned catalogue entries and optional category; `product_variants` — store-scoped unique SKU, JSON attributes and decimal price; `product_images` — URL, optional Instagram media ID/storage key and display order.                                                                                                                                                                      |
| Inventory                  | `inventory` — one quantity/reserved balance per variant; `inventory_reservations` — quantity, status and expiry; `inventory_movements` — quantity change reason and time. Inventory authority remains PostgreSQL.                                                                                                                                                                                                                                    |
| Shopping                   | `carts` — optional customer association for guest carts; `cart_items` — product/variant and quantity, unique per cart/variant; `wishlists` — customer-owned list; `wishlist_items` — unique product per list.                                                                                                                                                                                                                                        |
| Commerce                   | `orders` — optional customer, parent status, PKR currency and total; `seller_orders` — per-store status under a parent order; `order_items` — product name, SKU, variant and purchase-price snapshots with quantity.                                                                                                                                                                                                                                 |
| Payments and finance       | `payments` — order, provider, amount and payment status; `payment_transactions` — provider reference and transaction status; `refunds` — amount, reason and status; `commissions` — seller-order commission; `settlements` — seller payout amount/status; `seller_ledger` — signed financial entries and references. Monetary values use decimals.                                                                                                   |
| Fulfilment                 | `shipments` — one shipment per seller order with carrier/tracking data; `shipment_events` — timestamped tracking history.                                                                                                                                                                                                                                                                                                                            |
| Notifications and platform | `notifications` — in-app messages/read time; `notification_preferences` — email/push switches; `email_delivery_logs` — provider delivery metadata; `outbox_events` — retryable event payloads and publication state; `reviews` — one review per user/product; `coupons` — unique code and active/expiry state; `audit_logs` — actor, action, entity and metadata.                                                                                    |

Important database constraints include unique storefront slugs, store-scoped SKUs, globally unique normalized contacts, one primary contact per user/type, one default address per user, unique cart variant lines, unique wishlist products, unique review per product/user, one shipment per seller order, foreign keys on declared relations, and indexes for lookup/expiry paths. The identity partial indexes are included in the additive `20261220035000_auth_identity` migration; not every scalar ID in the initial schema is yet a declared foreign-key relation.

## Orientation

Deploying? Read [`docs/deployment/README.md`](docs/deployment/README.md):
it covers the two environments, the environment variables each piece
actually reads, and what has to be settled before a first production
release.

New here? Read [`docs/memory-map.md`](docs/memory-map.md) first: it maps the
repository, says what to read before touching a given area, and lists the
invariants — money, stock, secrets and delegated authority — that are not
inferable from the code alone.

Working with an AI coding agent? Point it at [`AGENTS.md`](AGENTS.md), and use
the specialist definitions in [`.claude/agents/`](.claude/agents/) rather than
re-deriving the rules each time.

## Quick start

1. Install prerequisites: Node.js 22+, pnpm 9+, Docker.
2. Copy `.env.example` to `.env` and replace `JWT_SECRET` with a random value of at least 32 characters (for example, `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`).
3. Run `pnpm install`.
4. Run `pnpm docker:up`.
5. Run `pnpm db:generate`.
6. Run `pnpm db:migrate`.
7. Run `pnpm db:seed`.
8. Start the API and portals: `pnpm dev:api`, `pnpm dev:marketplace`, `pnpm dev:seller`, `pnpm dev:admin`.

API health: `GET http://localhost:3001/v1/health`.

## Root commands

- `pnpm dev` - run all configured development tasks
- `pnpm build` - build the monorepo
- `pnpm lint` - lint packages and applications
- `pnpm typecheck` - run TypeScript checks
- `pnpm test` - run test tasks
- `pnpm test:e2e` - run database-backed API integration tests (requires a migrated, disposable PostgreSQL database)
- `pnpm format:check` - verify formatting
- `pnpm docker:up|docker:down` - start or stop PostgreSQL and Redis
- `pnpm db:validate|db:generate|db:migrate|db:deploy|db:seed` - manage Prisma

Docker-backed services are local development infrastructure only. Meta, payment, email and SMS credentials are optional. Identity delivery uses a development mock and exposes preview verification codes only when `NODE_ENV=development` or `test`; it does not claim that a real message was sent.
