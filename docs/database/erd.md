# Initial ERD

Identity entities are `User`, `UserContact`, `UserAddress` and `Session`. Each user can have one `SellerProfile`, which owns one or more `Store` records. Store slugs are unique; store records hold public branding and optional contact details. Stores own products and Instagram accounts.

Catalogue entities are `Category`, `Product`, `ProductVariant` and `ProductImage`. Inventory uses `Inventory`, `InventoryReservation` and `InventoryMovement`. Carts contain variant cart items and wishlists contain products.

Commerce entities are `Order`, `SellerOrder` and immutable `OrderItem` snapshots. Payments link to transactions and refunds. Financial entities cover commissions, settlements and ledger entries. Fulfilment has shipments and events. Notifications, outbox, reviews, coupons and audit logs complete the foundation.
