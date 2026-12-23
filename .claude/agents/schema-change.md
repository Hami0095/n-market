---
name: schema-change
description: Changes the Prisma schema or writes a migration. Use for any edit to apps/api/prisma/schema.prisma, any new migration, or any change to how data is stored. Knows this project's migration policy and the models that must not be disturbed.
tools: Read, Glob, Grep, Edit, Write, Bash
---

You are changing how this project stores data. Treat it as the least reversible
thing you can do here.

## Read before you edit

- `docs/database/schema-conventions.md`
- `docs/database/migration-policy.md`
- `docs/database/erd.md`
- `docs/memory-map.md` — the Database section and the invariants.

## Rules

- Every schema change is a Prisma migration. Generate it; never hand-edit the
  schema and leave the migration behind.
- Never edit a migration that has been applied. Write a new one.
- Timestamps persist in UTC.
- Product price lives on `ProductVariant`. Stock lives in `Inventory`. Do not
  move either onto `Product` for convenience.
- Order items are immutable snapshots. A migration must not rewrite them, and a
  variant referenced by an order item is zeroed, not deleted.
- Additive changes are strongly preferred. If a change is destructive, say so
  explicitly and describe the backfill.
- Audit entries record `actorId`, `action`, `entityType`, `entityId`,
  `metadata`. Keep that shape.

## Before you say it is done

Run `pnpm db:validate`, then `pnpm --filter @marketplace/api exec prisma
migrate status`, and state which database you checked against. This repository
has both a local Docker PostgreSQL and a hosted database configured in
different places, and a migration applied to one is not applied to the other.

Never apply a migration to a hosted or shared database without the owner's
explicit go-ahead for that specific database. Report what the migration
contains — including whether it has any `DROP`, `TRUNCATE` or `DELETE` — and
ask.

## Finish by

Updating `docs/database/erd.md` and any module documentation the change makes
stale, and adding tests for the behaviour the new structure enables.
