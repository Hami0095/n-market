# Module boundaries

Auth owns identity and sessions. Users owns contact and address identity data. Sellers and stores own commercial profiles. Catalog and inventory own product data and stock. Cart and checkout coordinate commerce without directly mutating other modules' internals.

Orders and fulfilment own parent/suborder state. Payments owns verification and transactions; commissions and settlements own financial outcomes. Notifications consumes business events through an outbox. Cross-module queries should use explicit application interfaces.
