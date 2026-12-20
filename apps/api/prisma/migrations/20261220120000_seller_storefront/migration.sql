-- CreateEnum
CREATE TYPE "StoreTheme" AS ENUM ('MINIMAL', 'CLASSIC', 'BOLD');

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "contactEmail" TEXT,
ADD COLUMN     "contactPhone" TEXT,
ADD COLUMN     "instagramUsername" TEXT,
ADD COLUMN     "logoUrl" TEXT,
ADD COLUMN     "primaryColor" TEXT NOT NULL DEFAULT '#171717',
ADD COLUMN     "secondaryColor" TEXT NOT NULL DEFAULT '#f5f1eb',
ADD COLUMN     "theme" "StoreTheme" NOT NULL DEFAULT 'MINIMAL';

-- CreateIndex
CREATE INDEX "stores_sellerId_idx" ON "stores"("sellerId");
