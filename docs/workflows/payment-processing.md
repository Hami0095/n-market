# Payment processing workflow

Provider adapters accept a local order and return a provider-neutral result. Payment status is loaded or verified from the server, never trusted from the browser. Transactions record provider references and raw signed or sanitized provider data.

Webhooks verify signatures and are deduplicated. COD, refunds and reconciliation remain separate state transitions. Mock providers are explicitly local-only and cannot represent real successful money movement.
