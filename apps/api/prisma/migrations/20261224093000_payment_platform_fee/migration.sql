-- What the platform keeps out of each seller's charge.
--
-- Recorded per payment when the order is placed, so a later change to the
-- commission rate cannot restate what an existing order was meant to earn.
ALTER TABLE "payments" ADD COLUMN "platformFee" DECIMAL(12,2) NOT NULL DEFAULT 0;
