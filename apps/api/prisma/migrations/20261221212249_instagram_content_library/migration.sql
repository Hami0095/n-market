-- Instagram connection lifecycle and the store content library.
--
-- `instagram_accounts.updatedAt` is added WITH a default so the column can be
-- backfilled on a table that already has rows. Prisma's generated statement
-- omitted the default and would have failed on a non-empty table.

-- CreateEnum
CREATE TYPE "InstagramAccountState" AS ENUM ('CONNECTED', 'EXPIRED', 'REVOKED', 'ERROR');

-- CreateEnum
CREATE TYPE "StoreContentSource" AS ENUM ('INSTAGRAM', 'UPLOAD');

-- CreateEnum
CREATE TYPE "StoreContentKind" AS ENUM ('IMAGE', 'CAROUSEL', 'VIDEO');

-- CreateEnum
CREATE TYPE "StoreContentStatus" AS ENUM ('PENDING', 'VISIBLE', 'HIDDEN');

-- AlterEnum
ALTER TYPE "DelegatedPermission" ADD VALUE 'STORE_CONTENT_MANAGE';

-- AlterTable
ALTER TABLE "instagram_accounts" ADD COLUMN     "lastSyncedAt" TIMESTAMPTZ(3),
ADD COLUMN     "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "state" "InstagramAccountState" NOT NULL DEFAULT 'CONNECTED',
ADD COLUMN     "stateMessage" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "instagram_oauth_states" (
    "state" TEXT NOT NULL,
    "storeId" UUID NOT NULL,
    "initiatedBy" UUID NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instagram_oauth_states_pkey" PRIMARY KEY ("state")
);

-- CreateTable
CREATE TABLE "store_content_posts" (
    "id" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "source" "StoreContentSource" NOT NULL DEFAULT 'INSTAGRAM',
    "kind" "StoreContentKind" NOT NULL DEFAULT 'IMAGE',
    "status" "StoreContentStatus" NOT NULL DEFAULT 'PENDING',
    "sourceCaption" TEXT,
    "caption" TEXT,
    "headline" TEXT,
    "externalId" TEXT,
    "permalink" TEXT,
    "postedAt" TIMESTAMPTZ(3) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "store_content_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_content_images" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "storageKey" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "store_content_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_content_product_tags" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_content_product_tags_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instagram_oauth_states_storeId_idx" ON "instagram_oauth_states"("storeId");

-- CreateIndex
CREATE INDEX "instagram_oauth_states_expiresAt_idx" ON "instagram_oauth_states"("expiresAt");

-- CreateIndex
CREATE INDEX "store_content_posts_storeId_status_postedAt_idx" ON "store_content_posts"("storeId", "status", "postedAt");

-- CreateIndex
CREATE UNIQUE INDEX "store_content_posts_storeId_source_externalId_key" ON "store_content_posts"("storeId", "source", "externalId");

-- CreateIndex
CREATE INDEX "store_content_images_postId_position_idx" ON "store_content_images"("postId", "position");

-- CreateIndex
CREATE INDEX "store_content_product_tags_productId_idx" ON "store_content_product_tags"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "store_content_product_tags_postId_productId_key" ON "store_content_product_tags"("postId", "productId");

-- CreateIndex
CREATE INDEX "instagram_accounts_storeId_state_idx" ON "instagram_accounts"("storeId", "state");

-- AddForeignKey
ALTER TABLE "store_content_posts" ADD CONSTRAINT "store_content_posts_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_content_images" ADD CONSTRAINT "store_content_images_postId_fkey" FOREIGN KEY ("postId") REFERENCES "store_content_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_content_product_tags" ADD CONSTRAINT "store_content_product_tags_postId_fkey" FOREIGN KEY ("postId") REFERENCES "store_content_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_content_product_tags" ADD CONSTRAINT "store_content_product_tags_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
