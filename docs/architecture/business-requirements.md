# Business requirements

## Accounts

Customers may register with email or phone. Contacts belong to one user and are independently verified. Users can hold customer and seller roles. Browsing, categories and search remain available without registration.

## Sellers

Seller registration requires email and phone. Instagram professional-account authorization is mandatory for verification but does not prove legal business status. The seller shell exposes only Products, Orders, Customers and Settings.

## Catalogue and storefronts

Every product belongs to one store and seller. Products have variants; variants have store-scoped SKUs and independently tracked inventory. Products without natural variants use a default variant. Instagram media IDs and URLs are saved, and external storage is abstracted.

## Shopping and fulfilment

One cart can contain products from multiple sellers. Checkout creates one parent order and one seller order per participating store. Seller orders carry independent fulfilment and tracking; the parent order reflects suborder progress. Order items preserve product names, SKUs, variant attributes and purchase prices.

## Inventory

Inventory is variant-level, temporary reservations prevent overselling, expired reservations are released, and reservations commit stock only after confirmation. PostgreSQL, not Redis, is authoritative.

## Payments and financial records

Support COD and online payments. Keep provider integrations behind interfaces and verify server-side. Payments, transactions, commissions, settlements and refunds remain separate records. Automatic splitting is not assumed.

## Notifications

Email is MVP primary; website notifications are also required. Notifications use an event-driven outbox. Delivery providers are replaceable and future push notifications should use FCM-compatible boundaries.
