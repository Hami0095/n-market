# Local development

The database runs at `localhost:5432` and Redis at `localhost:6379` using Docker Compose. The API runs on 3001 and frontends on 3000, 3002 and 3003.

No real Meta, payment or email credential is required. Do not set a mock payment provider and interpret that as production payment success. Use fictional seed data only.

Copy `.env.example` to `.env` and replace `JWT_SECRET` with at least 32 random characters. The API loads the repository-root `.env` for local startup. The identity email/SMS adapter is a mock: under `NODE_ENV=development`, verification and reset codes appear in the API response for local testing only. No real email or SMS is sent. Configure a production delivery provider before enabling registration outside local development.

Database-backed API tests require a migrated, disposable PostgreSQL database. On PowerShell, set `DATABASE_URL`, `JWT_SECRET` (at least 32 characters), and `NODE_ENV=test`, then run `pnpm db:deploy` and `pnpm test:e2e`. The tests create uniquely prefixed accounts and remove them when finished.
