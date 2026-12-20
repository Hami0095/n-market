# Checkout workflow

1. Validate cart server-side and resolve current variant prices.
2. Reserve each variant atomically for a short expiration window.
3. Create the parent order and seller suborders in one transaction.
4. Snapshot product names, SKUs, variant attributes and purchase prices.
5. Initiate COD or a verified online payment provider flow.
6. Commit inventory only after confirmed checkout/payment rules.
7. Publish outbox events for notifications and downstream handling.
