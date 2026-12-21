-- Followers, and the removal of the unused VIDEO content kind.
--
-- Written by hand: `prisma migrate dev` refuses to run non-interactively once
-- it sees an enum value being removed. The generated plan is reproduced below,
-- with the backfill safety the removal needs.

-- ---------------------------------------------------------------------------
-- Drop VIDEO from StoreContentKind
-- ---------------------------------------------------------------------------
--
-- PostgreSQL cannot remove a value from an enum in place, so the type is
-- recreated. Any row that somehow holds VIDEO is moved to IMAGE first rather
-- than failing the migration: the sync has never been able to produce one, so
-- such a row would be a hand-edit, and losing a kind is better than blocking a
-- deployment on it.
UPDATE "store_content_posts" SET "kind" = 'IMAGE' WHERE "kind" = 'VIDEO';

ALTER TYPE "StoreContentKind" RENAME TO "StoreContentKind_old";
CREATE TYPE "StoreContentKind" AS ENUM ('IMAGE', 'CAROUSEL');
ALTER TABLE "store_content_posts"
  ALTER COLUMN "kind" DROP DEFAULT,
  ALTER COLUMN "kind" TYPE "StoreContentKind"
    USING ("kind"::text::"StoreContentKind"),
  ALTER COLUMN "kind" SET DEFAULT 'IMAGE';
DROP TYPE "StoreContentKind_old";

-- ---------------------------------------------------------------------------
-- Followers
-- ---------------------------------------------------------------------------

CREATE TABLE "store_followers" (
    "id" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_followers_pkey" PRIMARY KEY ("id")
);

-- The unique pair is what makes following idempotent: a double tap on the
-- button cannot produce two rows, and the count stays honest without a cache.
CREATE UNIQUE INDEX "store_followers_storeId_userId_key" ON "store_followers"("storeId", "userId");

-- Serves "stores I follow", newest first.
CREATE INDEX "store_followers_userId_createdAt_idx" ON "store_followers"("userId", "createdAt");

ALTER TABLE "store_followers" ADD CONSTRAINT "store_followers_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_followers" ADD CONSTRAINT "store_followers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
