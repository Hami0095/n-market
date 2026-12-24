# Production image for @marketplace/api.
#
# Built from the REPO ROOT, not from apps/api:
#   docker build -f apps/api/Dockerfile -t marketplace-api .
# The API imports @marketplace/types and @marketplace/validation as workspace
# packages and resolves them through tsconfig paths, so the build needs the
# whole workspace and the single root lockfile. A build context of apps/api
# can see neither.

# --- build ----------------------------------------------------------------
FROM node:22-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /repo

# Manifests first, so a change to source code does not re-resolve the
# dependency tree. --frozen-lockfile means a deploy can never quietly install
# a different tree than CI tested.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/types/package.json packages/types/
COPY packages/validation/package.json packages/validation/
COPY packages/config/package.json packages/config/
RUN pnpm install --frozen-lockfile --filter @marketplace/api... --filter @marketplace/config

COPY apps/api apps/api
COPY packages packages
COPY turbo.json ./

# The Prisma client is generated code, not a published artefact. Without this
# step @prisma/client exports no models or enums and the build fails on every
# Role, ContactType and Prisma.Decimal.
RUN pnpm --filter @marketplace/api prisma:generate
RUN pnpm --filter @marketplace/api build

# devDependencies are deliberately NOT pruned, and this is not an oversight.
# `pnpm prune --prod` reinstalls the modules directory from scratch, which
# discards the generated client in node_modules/.prisma/client -- verified: the
# image still starts and PrismaClient still constructs, but it exposes no
# models at all, so the first query fails at runtime instead of at build time.
# Re-running `prisma generate` after the prune is not available either, because
# the Prisma CLI is itself a devDependency and the prune removes it. A larger
# image is the cheaper problem.

# --- runtime --------------------------------------------------------------
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
# Prisma's query engine is dynamically linked against OpenSSL on Alpine.
RUN apk add --no-cache openssl && \
    addgroup -S app && adduser -S app -G app

WORKDIR /repo

# node_modules is copied as a whole tree because pnpm's layout is a graph of
# symlinks between the virtual store and each package. Copying only
# apps/api/node_modules would hand the runtime a forest of dangling links.
COPY --from=build --chown=app:app /repo/node_modules ./node_modules
COPY --from=build --chown=app:app /repo/packages ./packages
COPY --from=build --chown=app:app /repo/apps/api ./apps/api

WORKDIR /repo/apps/api
USER app

# main.ts loads ./.env or ../../.env when one exists and otherwise reads the
# real environment. No .env is copied into the image on purpose: a deployed API
# is configured by its host, never by secrets baked into a layer.
ENV API_PORT=3001
EXPOSE 3001

# The host's own check should hit GET /v1/health. This keeps the container
# honest on a host that has none.
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||3001)+'/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# tsconfig sets rootDir to the repo root, so the compiler mirrors the
# workspace layout under dist/ and the entry point is nested. Flattening this
# would mean changing rootDir, which would also move the compiled workspace
# packages the API imports.
CMD ["node", "dist/apps/api/src/main.js"]
