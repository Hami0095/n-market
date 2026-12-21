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

## Database changes

Create a Prisma migration for every schema change. Never edit an applied migration. Document destructive changes and backfill strategy.
