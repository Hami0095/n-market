# Troubleshooting

- Port conflicts: stop the conflicting process or change the application port.
- Database unavailable: run `pnpm docker:up` and wait for PostgreSQL health.
- Prisma client errors: run `pnpm db:generate`.
- Migration errors: verify `DATABASE_URL` and inspect Docker container logs.
- pnpm workspace resolution: rerun `pnpm install --frozen-lockfile`.
- Next.js stale types: stop the dev server and rerun `pnpm typecheck`.
