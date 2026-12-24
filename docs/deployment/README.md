# Deployment

Two environments. `develop` releases to **staging**, `main` releases to
**production**. Nothing deploys from a feature branch.

| Piece                                        | Where it runs                     | Released by                              |
| -------------------------------------------- | --------------------------------- | ---------------------------------------- |
| `apps/marketplace` (`@marketplace/web`)      | Vercel                            | Vercel Git integration                   |
| `apps/seller-portal` (`@marketplace/seller`) | Vercel                            | Vercel Git integration                   |
| `apps/admin-portal` (`@marketplace/admin`)   | Vercel                            | Vercel Git integration                   |
| `apps/api` (`@marketplace/api`)              | Node host, from a container image | `.github/workflows/deploy.yml`           |
| PostgreSQL                                   | Supabase                          | Prisma Migrate, from the deploy workflow |
| Object storage                               | Supabase Storage                  | —                                        |

PostgreSQL is authoritative. There is no Redis in either environment, and none
is needed: `REDIS_URL` appears in `.env.example` but no application code reads
it. Do not provision one until something does.

## The three Vercel projects

One Vercel project per application, all pointing at this repository. The only
setting that matters for a pnpm/Turborepo monorepo is **Root Directory**:

| Vercel project | Root Directory       |
| -------------- | -------------------- |
| marketplace    | `apps/marketplace`   |
| seller-portal  | `apps/seller-portal` |
| admin-portal   | `apps/admin-portal`  |

With Root Directory set, Vercel detects the pnpm workspace, installs from the
root lockfile, and builds in the app directory. Each app carries a `vercel.json`
holding the rest, so the build is described in the repository rather than in
three dashboards that can quietly diverge.

`ignoreCommand` runs `turbo-ignore`, which skips a build when the commit
touched nothing the app depends on. Workspace packages count as dependencies,
so a change to `@marketplace/ui` still rebuilds all three.

Set **Production Branch** to `main` on each project. Vercel then treats
`develop` as a preview deployment; give that preview a stable staging domain so
the three staging apps can refer to one another by a fixed URL.

### Build-time versus run-time variables

`NEXT_PUBLIC_*` values are inlined into the browser bundle at build time, not
read when the app runs. Two consequences that cause real incidents:

- Changing one in the Vercel dashboard does nothing until the app is rebuilt.
- They are public. Never put a service-role key or any API secret behind the
  `NEXT_PUBLIC_` prefix.

`turbo.json` declares these names in the `build` task's `env` list. Without
that, Turborepo's cache key ignores them and a cached build can be served with
another environment's values inlined.

## The API host

The workflow builds `apps/api/Dockerfile` and pushes it to
`ghcr.io/<owner>/<repo>/api`, tagged with the commit SHA. Any host that can pull
a container image works -- Railway, Render, Fly.io, Cloud Run. The image is
deliberately host-neutral; only the release step is host-specific.

The image is built from the **repository root**, because the API imports
`@marketplace/types` and `@marketplace/validation` as workspace packages:

```sh
docker build -f apps/api/Dockerfile -t marketplace-api .
```

Host settings:

- **Port** `3001`, or set `API_PORT`.
- **Health check** `GET /v1/health`. The route is unauthenticated and returns
  200 with a JSON body. Note the `/v1` prefix -- the API mounts everything
  under it, and a check against `/health` gets a 404.
- **Start command** none. The image's `CMD` is correct. Do not override it with
  `node dist/main.js`: `tsconfig.json` sets `rootDir` to the repository root, so
  the compiler mirrors the workspace layout and the entry point is
  `dist/apps/api/src/main.js`.

Finish the release step in `.github/workflows/deploy.yml` once the host is
chosen. It currently fails loudly when `API_DEPLOY_HOOK_URL` is unset, rather
than reporting a success that released nothing.

## Secrets and variables

Per GitHub Environment (`staging`, `production`). Require reviewers on
`production`: the workflow applies migrations to a live database.

| Name                     | Kind     | Notes                                     |
| ------------------------ | -------- | ----------------------------------------- |
| `MIGRATION_DATABASE_URL` | secret   | Supabase **direct** connection, port 5432 |
| `API_DEPLOY_HOOK_URL`    | secret   | The API host's deploy trigger             |
| `API_PUBLIC_URL`         | variable | Used by the post-deploy health check      |

### Why migrations need the direct connection

Supabase offers a pooled connection on port 6543 and a direct one on 5432.
Prisma Migrate takes advisory locks and runs DDL, and neither survives a
transaction-mode pooler. Point `MIGRATION_DATABASE_URL` at 5432. The running
API may use either, but see the pooling note below.

## API environment

Every variable below is read by code on this branch. Values are per environment.

| Variable                          | Required     | Notes                                                                                                                                        |
| --------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                    | yes          | Read by Prisma from `schema.prisma`, not `process.env`                                                                                       |
| `NODE_ENV`                        | yes          | `production`                                                                                                                                 |
| `API_PORT`                        | no           | Defaults to 3001                                                                                                                             |
| `API_PUBLIC_URL`                  | yes          | The API's own public origin                                                                                                                  |
| `CORS_ORIGIN`                     | yes          | Comma-separated exact origins of the three apps. An empty value allows nothing, so a missing value shows up as every browser request failing |
| `COOKIE_SECURE`                   | yes          | `true` in both deployed environments                                                                                                         |
| `JWT_SECRET`                      | yes          | 32+ random bytes, different per environment                                                                                                  |
| `JWT_EXPIRES_IN`                  | no           | Defaults to 15m                                                                                                                              |
| `AUTH_REFRESH_TOKEN_TTL_DAYS`     | no           | Defaults to 30                                                                                                                               |
| `SUPABASE_URL`                    | **yes**      | See below                                                                                                                                    |
| `SUPABASE_SERVICE_ROLE_KEY`       | **yes**      | Server-side only. Never expose it to a browser                                                                                               |
| `SELLER_PORTAL_URL`               | yes          | Where the Instagram callback returns the seller                                                                                              |
| `CREDENTIAL_ENCRYPTION_KEY`       | if Instagram | 32 bytes; `openssl rand -base64 32`. Rotating it makes stored tokens unreadable and forces every seller to reconnect                         |
| `META_APP_ID` / `META_APP_SECRET` | if Instagram | Meta app credentials                                                                                                                         |
| `META_REDIRECT_URI`               | if Instagram | Must match the saved configuration exactly, `/v1` prefix included. HTTPS is mandatory                                                        |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are **hard requirements at
boot**, not optional. `SupabaseService.onModuleInit` throws without them and
the process exits before it listens — verified against the built image. A host
with no readiness gate will show this as a container that restarts forever.

### Declared but unused

These appear in `.env.example` but no code on this branch reads them:
`REDIS_URL`, `PAYMENT_PROVIDER`, `PAYMENT_RECONCILE_KEY`,
`PLATFORM_COMMISSION_PER_ITEM_MINOR`, `DEFAULT_BUYER_COUNTRY`,
`EMAIL_PROVIDER`, `SMS_PROVIDER`, `META_GRAPH_VERSION`,
`META_LOGIN_CONFIG_ID`, `NEXT_PUBLIC_ADMIN_URL`. Setting them changes nothing
today. They are listed here so nobody assumes a payment or notification path is
live because a variable for it is set.

## Next.js application environment

Set on all three Vercel projects, per environment:

| Variable                        | Notes                                                                                                                                  |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`           | Includes the `/v1` suffix                                                                                                              |
| `NEXT_PUBLIC_MARKETPLACE_URL`   |                                                                                                                                        |
| `NEXT_PUBLIC_SELLER_PORTAL_URL` |                                                                                                                                        |
| `NEXT_PUBLIC_SUPABASE_URL`      | Required for Google sign-in                                                                                                            |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The anon key, never the service-role key                                                                                               |
| `NEXT_PUBLIC_ENABLE_MOCKS`      | **Must be unset or `false`.** Set to `true` it substitutes sample data when an endpoint 404s, so a broken API looks like a working one |

## Releasing

1. Merge to `develop`. Vercel builds previews; the workflow releases the API to
   staging and applies migrations.
2. Check staging.
3. Open a pull request from `develop` to `main` and merge it. The same steps run
   against production, behind the environment's reviewers.

Migrations are applied **before** the new image serves traffic, so for the
length of a deploy the previous revision runs against the new schema. Every
migration must therefore be backward compatible with the revision still
running: add columns and tables, backfill, and drop only in a later release. A
migration that renames or drops a column in one step takes the site down.

To roll back the API, redeploy the previous `sha-<commit>` tag. **Migrations do
not roll back.** That asymmetry is the reason for the expand-only rule above.

## Before the first production release

- [ ] Create the `develop` branch. It does not exist yet, so the staging half
      of the workflow has nothing to trigger it.
- [ ] Protect `main` and `develop`: no direct pushes, CI required.
- [ ] **Move API image uploads off local disk.** `LocalImageStorageProvider`
      writes to `process.cwd()/uploads` and `main.ts` serves that directory
      statically. Seller logos, covers and Instagram-imported media therefore
      vanish on every redeploy, and are invisible to a second instance. Product
      images already go from the browser straight to Supabase Storage; the API's
      own uploads need the same, behind the existing `ImageStorageProvider`
      interface. This blocks launch, not staging.
- [ ] Remove the `picsum.photos` entries from each `next.config.mjs`
      `remotePatterns` once placeholder imagery is gone.
- [ ] Decide on connection pooling. Supabase's direct connection has a modest
      connection limit, and each API instance holds a Prisma pool. Either keep
      one instance or point the running API at the pooler on 6543 with
      `?pgbouncer=true`, keeping migrations on 5432.
- [ ] Confirm `CORS_ORIGIN` lists the real deployed origins, including the
      staging preview domains.
- [ ] Confirm `NEXT_PUBLIC_ENABLE_MOCKS` is not `true` anywhere.
- [ ] Register the production and staging `META_REDIRECT_URI` values in the
      Meta app configuration, if Instagram is enabled.
