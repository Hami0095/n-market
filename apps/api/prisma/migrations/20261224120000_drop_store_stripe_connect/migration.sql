-- Remove the Stripe connected-account columns from stores.
--
-- Connect cannot reach Pakistani sellers, which is where this marketplace's
-- sellers are, so the integration is withdrawn in favour of a seller ledger
-- and weekly settlement. These columns described an arrangement that can no
-- longer exist, and leaving them would invite code to trust them again.
DROP INDEX IF EXISTS "stores_stripeAccountId_key";

ALTER TABLE "stores" DROP COLUMN IF EXISTS "stripeAccountId";
ALTER TABLE "stores" DROP COLUMN IF EXISTS "stripeTransfersActive";
ALTER TABLE "stores" DROP COLUMN IF EXISTS "stripeRequirementsDue";
