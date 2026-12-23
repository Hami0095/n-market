-- Link a store to its Stripe connected account (Accounts v2).
--
-- Additive and nullable: every existing store keeps working with no account,
-- and is simply not payable through Connect until it has one.
ALTER TABLE "stores" ADD COLUMN "stripeAccountId" TEXT;
ALTER TABLE "stores" ADD COLUMN "stripeTransfersActive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "stores" ADD COLUMN "stripeRequirementsDue" JSONB;

-- One store per connected account, enforced by the database rather than by
-- application code: two stores sharing an account would send one seller's
-- money to another.
CREATE UNIQUE INDEX "stores_stripeAccountId_key" ON "stores"("stripeAccountId");
