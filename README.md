# Marketplace Monorepo

A production-minded foundation for a multi-vendor e-commerce marketplace targeting Pakistan. It is not a complete commerce implementation.

## Applications

| App                  | Package               | Local URL                |
| -------------------- | --------------------- | ------------------------ |
| Customer marketplace | `@marketplace/web`    | http://localhost:3000    |
| Seller portal        | `@marketplace/seller` | http://localhost:3002    |
| Admin portal         | `@marketplace/admin`  | http://localhost:3003    |
| NestJS API           | `@marketplace/api`    | http://localhost:3001/v1 |

## Quick start

1. Install prerequisites: Node.js 22+, pnpm 9+, Docker.
2. Run `cp .env.example .env` and adjust local values.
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
- `pnpm format:check` - verify formatting
- `pnpm docker:up|docker:down` - start or stop PostgreSQL and Redis
- `pnpm db:validate|db:generate|db:migrate|db:seed` - manage Prisma

Docker-backed services are local development infrastructure only. Meta, payment and email credentials are optional in the foundation and no real integration is assumed.
