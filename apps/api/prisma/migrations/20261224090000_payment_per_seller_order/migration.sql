-- Payment becomes per seller order, not per order.
--
-- A destination charge carries exactly one destination, so a basket spanning
-- two sellers cannot be collected as one charge. Existing rows keep a NULL
-- sellerOrderId and stay valid; only new orders populate it.
ALTER TABLE "payments" ADD COLUMN "sellerOrderId" UUID;

-- One payment per seller order: a second would be a second charge for the
-- same seller's share of the same basket.
CREATE UNIQUE INDEX "payments_sellerOrderId_key" ON "payments"("sellerOrderId");

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_sellerOrderId_fkey"
  FOREIGN KEY ("sellerOrderId") REFERENCES "seller_orders"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Orders are read by reference constantly; their payments are always fetched
-- with them.
CREATE INDEX "payments_orderId_idx" ON "payments"("orderId");
