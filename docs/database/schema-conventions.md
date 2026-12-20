# Schema conventions

- UUID primary keys.
- PostgreSQL foreign keys and cascade rules.
- Money uses `Decimal(12, 2)` and never JavaScript floats.
- UTC `TIMESTAMPTZ` timestamps.
- Store-scoped SKUs are unique by `(storeId, sku)`.
- Storefront slugs are unique.
- Active reservations use expiration and status indexes.
- Quantity and positive invariants belong in database constraints or transactional service checks.
- Partial unique constraints for one primary contact and active reservations should be migration migrations as PostgreSQL indexes.
- Order items store product name, SKU, variant attributes and purchase price snapshots.
