-- Imported Instagram profile information, held apart from the seller's own
-- store branding.
--
-- A separate table rather than columns on `stores`: the import must never be
-- able to overwrite `stores.name`, `stores.bio` or `stores.logo_url`, and
-- keeping the two in different rows makes that structural rather than a rule
-- somebody has to remember. The `use_biography` and `use_picture` flags are
-- the seller's explicit opt-in and both start off.
--
-- Additive only. Nothing here touches an existing column.
CREATE TABLE "store_instagram_profiles" (
    "id" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "instagramUserId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT,
    "accountType" TEXT,
    "biography" TEXT,
    "pictureUrl" TEXT,
    "pictureKey" TEXT,
    "followersCount" INTEGER,
    "followsCount" INTEGER,
    "mediaCount" INTEGER,
    "unavailableFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "useBiography" BOOLEAN NOT NULL DEFAULT false,
    "usePicture" BOOLEAN NOT NULL DEFAULT false,
    "syncedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "store_instagram_profiles_pkey" PRIMARY KEY ("id")
);

-- One per store: a store has one public page, so it has one imported profile.
CREATE UNIQUE INDEX "store_instagram_profiles_storeId_key" ON "store_instagram_profiles"("storeId");

ALTER TABLE "store_instagram_profiles"
    ADD CONSTRAINT "store_instagram_profiles_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "stores"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
