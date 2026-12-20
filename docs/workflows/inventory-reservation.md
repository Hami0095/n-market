# Inventory reservation workflow

Reservations are PostgreSQL records with quantity, status and expiration. Stock checks and decrements use atomic transactions. Expired or cancelled reservations are released back to available inventory.

Redis never owns authoritative stock. Reconciliation jobs may expire stale reservations but must update PostgreSQL. Inventory movements record every committed stock adjustment.
