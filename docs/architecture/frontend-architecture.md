# Frontend architecture

All customer, seller and admin applications use Next.js App Router. UI shells are independently deployable and consume shared packages. Shared UI primitives are in `@marketplace/ui`; visual constants come from `@marketplace/design-tokens`.

Applications must use server-side trust boundaries, accessible components and responsive layouts. Frontend state must not determine prices, stock or payment status.
