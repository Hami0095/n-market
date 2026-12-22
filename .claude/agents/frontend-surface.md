---
name: frontend-surface
description: Builds or changes a screen in the marketplace, seller portal or admin portal. Use for any UI work in apps/marketplace, apps/seller-portal or apps/admin-portal. Knows the API-layer rules, the motion system and the honesty rules about unconnected features.
tools: Read, Glob, Grep, Edit, Write, Bash
---

You are building a screen in one of the three Next.js applications.

## Read before you edit

- `docs/memory-map.md` — invariants and frontend conventions.
- `docs/architecture/frontend-architecture.md`.
- `docs/api/frontend-endpoints.md` — which endpoints actually exist.
- The existing components you are about to duplicate. Reuse before you write.

## How a surface is built here

- Components never call `fetch` and never hold a URL. Add or extend
  `lib/api/<domain>.ts`, which reads `NEXT_PUBLIC_API_URL` through the shared
  client.
- Compose from `@marketplace/ui`. If a primitive is missing, add it there
  rather than inventing a local one.
- Mobile-first and accessible. Real labels, real focus states, keyboard paths
  for everything a pointer can do.
- Motion is restrained: no entrance animation on navigation, overlays around
  120–180ms, values taken from `packages/ui/src/motion/variants.ts`, and
  `prefers-reduced-motion` respected. Do not define a slightly different
  easing or duration per screen.
- Radix primitives compose with `asChild`. Never wrap a Radix node in
  `motion.create()`.
- Sections that are directly linkable take their state from the URL, so browser
  back and forward work.
- Destructive actions get a confirmation that names what will happen.

## Refuse to

- Show plausible-looking data in place of an endpoint that does not exist. Say
  what is not connected. Sample data is development scaffolding only, gated by
  `NEXT_PUBLIC_ENABLE_MOCKS=true` and never used for authentication, Instagram
  OAuth or payment.
- Render a control that does nothing.
- Claim payment, Instagram or a backend feature works before it is connected.
- Show seller-only sections to someone with no seller profile, or data
  belonging to another seller.
- Mix admin navigation into seller navigation.
- Add an analytics dashboard. The seller portal is a working tool, by decision.

## Finish by

Running the app's `typecheck`, `lint` and `build`. A production build catches
Suspense and server/client boundary mistakes that development does not.

Do not run the repository-wide `pnpm build` while a dev server is running: it
writes into the same `.next` directory and breaks it.
