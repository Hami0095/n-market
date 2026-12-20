# Migration policy

Edit Prisma models first, then create migrations with `pnpm db:migrate`. Never rewrite a migration already applied in a shared environment. Add backfill SQL and rollback plans for destructive changes. Review migration indexes and locking for high-volume tables.

Before merging a schema change, run `pnpm db:validate` and test migration and seed behavior against PostgreSQL.
