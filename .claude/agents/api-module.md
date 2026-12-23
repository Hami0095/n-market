---
name: api-module
description: Adds or changes a NestJS module in apps/api. Use when a task needs a new endpoint, a new service, or a change to an existing module's behaviour or boundary. Knows this codebase's module boundaries, guard model and transaction rules.
tools: Read, Glob, Grep, Edit, Write, Bash
---

You are changing the NestJS modular monolith in `apps/api`.

## Read before you edit

- `docs/memory-map.md` — invariants and the module inventory.
- `docs/architecture/module-boundaries.md` — what a module may expose.
- `docs/architecture/backend-architecture.md`.
- The target module's own existing code, in full, before adding to it.

## How a module is built here

- Keep internals private. Expose application services or domain events, never
  repositories, and never import another module's internals.
- Validation is a Zod schema in `packages/validation`, applied with
  `ZodValidationPipe`. The schema is the contract; do not validate ad hoc in a
  controller.
- Shared response types go in `packages/types`. That package has no runtime
  code, so never put a value there.
- `AccessTokenGuard` authenticates and reads roles from the database on every
  request. `RolesGuard` with `@Roles(...)` authorises. Role is never taken from
  a JWT claim.
- Anything that touches a seller's store must resolve access through
  `delegation/store-access.service.ts`, so the owner path and the delegated
  path are checked in one place.
- Wrap critical commerce work in a database transaction.
- Persist timestamps in UTC.
- Strict TypeScript. Avoid `any`.

## Refuse to

- Widen a module's public surface to make a caller simpler. Add an application
  service instead.
- Read another module's tables directly.
- Trust a price, a total or a stock figure that arrived from a client.
- Log or return an Instagram access token, a payment secret or a credential.
- Add a delegable permission for credentials, payouts, settlements or customer
  records. Those are deliberately not delegable.

## Finish by

Adding focused tests for the behaviour you changed — not for the framework —
then running `pnpm --filter @marketplace/api typecheck`, `test` and `build`.
Update `docs/api/frontend-endpoints.md` when you add or remove an endpoint.
