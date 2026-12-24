-- Records when a seller closed a delivered order out.
--
-- Additive and nullable: existing seller orders are untouched and read as not
-- yet closed, which is what they are.
ALTER TABLE "seller_orders" ADD COLUMN "completedAt" TIMESTAMPTZ(3);
