# System overview

The platform is a pnpm monorepo operated as a modular monolith. Three Next.js applications provide customer, seller and admin experiences. A NestJS API owns business rules and persistence. Shared packages hold UI primitives, types, validation and design tokens.

PostgreSQL is the source of truth. Redis supports caching and BullMQ jobs. Supabase Storage is represented behind a future media-storage interface. Meta Instagram, email and payment providers are integration boundaries with local mock implementations where needed.
