# Backend architecture

NestJS modules are grouped under `src/modules` by business domain. Modules expose application services or domain events instead of reaching into another module's persistence model. A root domain module currently imports the initial module scaffolding.

Critical operations use database transactions and PostgreSQL constraints. Jobs must be retryable and external webhooks must verify signatures and deduplicate events. Sensitive provider tokens remain server-only.
