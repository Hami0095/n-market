-- Links each order item to the seller order it belongs to, and snapshots the
-- commission rate it was sold under.
--
-- Additive. Both columns are nullable or defaulted, so the orders that already
-- exist are untouched and remain readable.

ALTER TABLE "order_items" ADD COLUMN "sellerOrderId" UUID;

ALTER TABLE "order_items"
    ADD COLUMN "commissionPerUnitMinor" BIGINT NOT NULL DEFAULT 0;

CREATE INDEX "order_items_sellerOrderId_idx" ON "order_items"("sellerOrderId");

ALTER TABLE "order_items"
    ADD CONSTRAINT "order_items_sellerOrderId_fkey"
    FOREIGN KEY ("sellerOrderId") REFERENCES "seller_orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- A rate is a whole, non-negative number of minor units. A negative rate would
-- pay the seller a commission.
ALTER TABLE "order_items"
    ADD CONSTRAINT "order_items_commission_non_negative"
    CHECK ("commissionPerUnitMinor" >= 0);
