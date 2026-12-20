# Claude Code repository instructions

Before changing shared interfaces, database structures or backend boundaries, read `docs/architecture/`, `docs/database/` and the relevant module documentation.

## Architecture

This is a pnpm/Turborepo monorepo with Next.js applications and a NestJS modular monolith. PostgreSQL is authoritative. Redis is for caching and jobs, never inventory authority. External providers must remain behind interfaces.

## Rules

- Preserve strict TypeScript and avoid `any`.
- Keep module internals private and expose explicit application services or domain events.
- Never place Instagram access tokens or payment secrets in frontend code or logs.
- Verify payment status server-side. Never trust frontend prices or stock.
- Use Prisma migrations for database changes and UTC timestamps for persistence.
- Preserve immutable order-item snapshots.
- Use database transactions for critical commerce operations.
- Keep UI mobile-first and accessible.
- Add focused tests for business behavior.
- Update related documentation and workflows for architectural changes.

## Workflow

Use `develop` for integration and `main` for stable releases. Create `feature/*`, `fix/*`, or `docs/*` branches. No direct commits to protected branches. Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:validate`, and `pnpm build` before a PR.
