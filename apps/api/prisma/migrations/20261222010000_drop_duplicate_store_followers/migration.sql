-- One follow table, not two.
--
-- Two follow systems were built in parallel: `store_followers` here and
-- `store_follows` on the catalogue branch. They model the same relationship,
-- so keeping both would split a seller's followers across two tables and make
-- every count wrong. `store_follows` is the one that survives.
--
-- `store_followers` was already applied in a shared environment, so the
-- migration that created it is left alone and this one removes it instead of
-- rewriting history.

-- Carry across anything already followed, so nobody silently loses a seller
-- they followed before the two systems were reconciled. The guard is for
-- environments where the earlier table was never created; the conflict clause
-- is for a customer who happened to follow the same store through both.
DO $$
BEGIN
  IF to_regclass('public.store_followers') IS NOT NULL THEN
    INSERT INTO "store_follows" ("userId", "storeId", "createdAt")
    SELECT "userId", "storeId", "createdAt" FROM "store_followers"
    ON CONFLICT ("userId", "storeId") DO NOTHING;
  END IF;
END $$;

DROP TABLE IF EXISTS "store_followers";
