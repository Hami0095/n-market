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

## The four Vercel projects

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

## The API on Vercel

The API is a fourth Vercel project, Root Directory `apps/api`. It is **not** a
long-running server there:

- `api/index.ts` exports the handler. It must never call `app.listen()` --
  pointing Vercel at an entry that starts a listener makes every request fail
  with `FUNCTION_INVOCATION_FAILED`, because the platform invokes an exported
  handler and never dials a port.
- `src/bootstrap.ts` holds the configuration both entry points share, so the
  port listener used locally and the serverless handler cannot drift apart.
  CORS, helmet or the `/v1` prefix applied in one and not the other is how a
  deployed API ends up behaving unlike the one that was tested.
- `vercel.json` rewrites every path to that one function, so routes stay at
  `/v1/...` rather than moving under `/api/`.
- The initialised app is cached across warm invocations, along with its Prisma
  connection pool. A failed cold start is deliberately not cached, so one
  transient fault is not replayed to every later request on that instance.
- `vercel-build` runs `prisma generate` before `nest build`. The Prisma client
  is generated code; without it the build fails on every `Role` and
  `Prisma.Decimal`.

Health check: `GET /v1/health`, unauthenticated, 200 with a JSON body. Note the
`/v1` prefix -- a check against `/health` gets a 404.

### What serverless costs us

Three real consequences, none of which fail loudly:

- **Rate limiting is per instance, not global.** `ThrottlerModule` keeps its
  counters in memory, so the configured 120 requests a minute applies to each
  instance separately. It does not error; it simply stops being the limit it
  appears to be. Making it global needs shared storage, which is not worth a
  database write per request until abuse is real.
- **No background work.** There is no process between requests, so anything
  scheduled has to arrive as a request, via Vercel Cron.
- **Cold starts open database connections.** See the pooling note below; this
  is the one that will bite first.

### Database connections

This is the setting most likely to take the site down under load, and the two
ports are not interchangeable:

| Used by                 | Port     | Mode        | Why                                                                                   |
| ----------------------- | -------- | ----------- | ------------------------------------------------------------------------------------- |
| The running API         | **6543** | transaction | Each cold start otherwise opens a new Prisma pool and exhausts the connection limit   |
| `prisma migrate deploy` | **5432** | session     | Migrate takes advisory locks and runs DDL, neither of which survives transaction mode |

So the API's `DATABASE_URL` points at 6543 with
`?pgbouncer=true&connection_limit=1`, while `MIGRATION_DATABASE_URL` points at 5432. Setting the API to 5432 appears to work and then fails under concurrency,
which is the worst way for this to go wrong.

## Secrets and variables

Per GitHub Environment (`staging`, `production`). Require reviewers on
`production`: the workflow applies migrations to a live database.

| Name                     | Kind     | Notes                                |
| ------------------------ | -------- | ------------------------------------ |
| `MIGRATION_DATABASE_URL` | secret   | Port **5432**, never 6543. See below |
| `API_PUBLIC_URL`         | variable | Used by the post-deploy health check |

Each environment points at **its own Supabase project**. Staging must not share
a database with production: `main` merging a bad migration would otherwise
alter the data the team develops against, with no separate copy to catch it
first.

The `production` environment also carries a required reviewer and is restricted
to the `main` branch; `staging` is restricted to `develop`. A deployment from
any other branch is rejected before it runs.

### Which port migrations need

Supabase exposes two ports, and the distinction is the port, not the hostname:

- **6543, transaction mode.** A new backend per statement. Prepared statements
  and advisory locks do not survive it, so Prisma Migrate cannot run here.
- **5432, session mode.** One backend for the life of the connection. Migrations
  work. The pooler host on 5432 is fine, and is what Supabase now hands out by
  default; a direct non-pooled connection on 5432 works equally well.

So `MIGRATION_DATABASE_URL` needs port 5432. The widespread shorthand "use the
direct connection" is really about avoiding transaction mode on 6543.

A password with a reserved character must be percent-encoded in the URL --
`@` becomes `%40` -- or the host is parsed as part of the password and the
connection fails with a confusing DNS error.

## API environment

Every variable below is read by code on this branch. Values are per environment.

| Variable                          | Required          | Notes                                                                                                                                        |
| --------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                    | yes               | Read by Prisma from `schema.prisma`, not `process.env`                                                                                       |
| `NODE_ENV`                        | yes               | `production`                                                                                                                                 |
| `API_PORT`                        | no                | Defaults to 3001                                                                                                                             |
| `API_PUBLIC_URL`                  | yes               | The API's own public origin                                                                                                                  |
| `CORS_ORIGIN`                     | yes               | Comma-separated exact origins of the three apps. An empty value allows nothing, so a missing value shows up as every browser request failing |
| `COOKIE_SECURE`                   | yes               | `true` in both deployed environments                                                                                                         |
| `JWT_SECRET`                      | yes               | 32+ random bytes, different per environment                                                                                                  |
| `JWT_EXPIRES_IN`                  | no                | Defaults to 15m                                                                                                                              |
| `AUTH_REFRESH_TOKEN_TTL_DAYS`     | no                | Defaults to 30                                                                                                                               |
| `SUPABASE_URL`                    | **yes**           | See below                                                                                                                                    |
| `SUPABASE_SERVICE_ROLE_KEY`       | **yes**           | Server-side only. Never expose it to a browser                                                                                               |
| `SELLER_PORTAL_URL`               | yes               | Where the Instagram callback returns the seller                                                                                              |
| `IMAGE_STORAGE`                   | **yes on Vercel** | Set to `supabase`. Unset it defaults to `local`, which writes to disk and fails on a read-only filesystem                                    |
| `SUPABASE_IMAGE_BUCKET`           | no                | Defaults to `store-images`                                                                                                                   |
| `CREDENTIAL_ENCRYPTION_KEY`       | if Instagram      | 32 bytes; `openssl rand -base64 32`. Rotating it makes stored tokens unreadable and forces every seller to reconnect                         |
| `META_APP_ID` / `META_APP_SECRET` | if Instagram      | Meta app credentials                                                                                                                         |
| `META_REDIRECT_URI`               | if Instagram      | Must match the saved configuration exactly, `/v1` prefix included. HTTPS is mandatory                                                        |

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
| `NEXT_PUBLIC_SUPABASE_URL`      | Google sign-in, and product image upload                                                                                               |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The publishable key (`sb_publishable_...`), or a legacy anon key. Never a secret or service-role key                                   |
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

- [x] Create the `develop` branch, and protect both branches: pull requests
      required, force pushes and deletion blocked. No status check is required
      yet, and `enforce_admins` is off, so an admin can still push directly.
- [x] **Move API image uploads off local disk.** Done:
      `SupabaseImageStorageProvider` files them in Supabase Storage, selected by
      `IMAGE_STORAGE=supabase`. The `store-images` bucket must exist and be
      public. Validation is shared with the local provider, so the content-type
      allowlist, the 5 MB cap and the magic-byte check cannot drift apart.
- [ ] Remove the `picsum.photos` entries from each `next.config.mjs`
      `remotePatterns` once placeholder imagery is gone.
- [ ] Create a Supabase project for production, separate from the one used for
      development and staging, and set `MIGRATION_DATABASE_URL` on the
      `production` environment to its port-5432 connection string.
- [ ] Point the API's `DATABASE_URL` at port 6543 with
      `?pgbouncer=true&connection_limit=1`, keeping `MIGRATION_DATABASE_URL` on 5432. Port 5432 for the API appears to work and then fails under
      concurrency.
- [ ] Confirm `CORS_ORIGIN` lists the real deployed origins, including the
      staging preview domains.
- [ ] Confirm `NEXT_PUBLIC_ENABLE_MOCKS` is not `true` anywhere.
- [ ] Register the production and staging `META_REDIRECT_URI` values in the
      Meta app configuration, if Instagram is enabled.
