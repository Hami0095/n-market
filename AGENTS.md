# Working in this repository with an AI coding agent

This file is the entry point for AI coding agents. Humans want
[`README.md`](README.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Read these, in order

1. [`docs/memory-map.md`](docs/memory-map.md) — where everything lives, what to
   read before touching it, and the invariants that must not break.
2. [`CLAUDE.md`](CLAUDE.md) — the working rules for this codebase.
3. The module documentation for whatever you are about to change. The memory
   map's "Where to look for a given task" table names it.

Do not start editing before step 1. This codebase has hard rules about money,
stock, secrets and delegated authority that are not inferable from the code in
front of you.

## The short version

- PostgreSQL is authoritative. Redis is cache and jobs, never inventory
  authority.
- Never trust a price or a stock figure from the frontend. Verify payment
  server-side.
- Order items are immutable snapshots.
- Instagram tokens and payment secrets never reach frontend code or logs.
- Delegated admin access is not impersonation: a seller approves it, can only
  narrow it, it expires, they can revoke it instantly, every action is audited
  under the administrator's own id, and publishing is not delegable.
- Never execute seller-provided HTML, CSS or JavaScript.
- Never claim a feature works before it is connected, and never substitute
  plausible fake data for a missing endpoint.
- Strict TypeScript. Avoid `any`.
- Every schema change is a Prisma migration. Never edit an applied one.

## Before you open a pull request

```
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm db:validate
pnpm build
```

All six must pass. Add focused tests for business behaviour, and update the
documentation an architectural change makes stale.

Never bypass authentication or fabricate a permission to make a test pass, and
do not report a feature as working unless you have actually exercised it.

## Specialist agents

[`.claude/agents/`](.claude/agents/) holds subagent definitions for the work
that recurs here: building an API module, building a frontend surface, changing
the schema, and reviewing changes that touch delegated access or commerce
integrity. Each one states what to read and what to refuse. Use them rather
than re-deriving the rules.
