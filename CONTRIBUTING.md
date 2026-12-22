# Contributing

Before your first change, read [`docs/memory-map.md`](docs/memory-map.md). It
maps the repository and states the invariants this codebase will not bend on.
If you are working with an AI coding agent, point it at
[`AGENTS.md`](AGENTS.md).

## Branching

- `main`: stable, releasable code.
- `develop`: integration branch.
- `feature/<module>-<description>`: new work.
- `fix/<module>-<description>`: defect fixes.
- `docs/<description>`: documentation-only changes.

Protected branches receive changes only through reviewed pull requests.

## Pull request requirements

Include purpose, affected modules, UI screenshots, tests, migration details, environment changes, and breaking changes. Keep PRs focused and do not overwrite unrelated work.

## Coding standards

Use strict TypeScript, no unnecessary `any`, Prettier formatting, ESLint, small functions and meaningful errors. Shared package APIs require a compatibility review. Unit-test business logic and integration-test critical flows.

## Parallel development

Prefer module-owned files and stable package exports. Avoid unrelated global refactors. When a shared interface or schema changes, update all consumers and document the migration. Resolve ownership or conflict concerns in the PR before merge.

## Running it locally

```sh
pnpm install
cp .env.example .env            # the API reads this
pnpm db:deploy                  # apply migrations
pnpm db:seed                    # sellers, products, posts — all fictional
pnpm dev                        # marketplace :3000, seller :3002, admin :3003
pnpm dev:api                    # the API, :3001 — `pnpm dev` does not start it
```

`pnpm dev` runs `turbo dev`, and `apps/api` has no `dev` script, so the API
needs its own command.

`NEXT_PUBLIC_*` variables go in **each app's own** `.env.local`, not the root
`.env` — Next reads `.env` from the app directory, so a flag set at the root
silently does nothing.

### Signing in

The seed gives every account `passwordHash: null`, because a known password in
a seeded row is a working credential in version control. To get a seller login,
set one deliberately:

```sh
DEV_LOGIN_EMAIL=orders@sanathreadworks.pk \
DEV_LOGIN_PASSWORD='choose-your-own' \
pnpm --filter @marketplace/api exec tsx prisma/dev-login.ts
```

It will not create an account — the email must already belong to one. Then sign
in on the **marketplace**, not the portal: `localhost:3000/login?next=seller`.
The portal has no login page of its own; its middleware sends you there and
back, and the session is an httpOnly cookie rather than a token in the page.

## Database changes

Create a Prisma migration for every schema change. Never edit an applied migration. Document destructive changes and backfill strategy.
