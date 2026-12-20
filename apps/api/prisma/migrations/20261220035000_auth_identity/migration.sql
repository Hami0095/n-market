-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "IdentityTokenPurpose" AS ENUM ('EMAIL_VERIFICATION', 'PHONE_VERIFICATION', 'PASSWORD_RESET');

-- DropIndex
DROP INDEX "user_contacts_type_value_idx";

-- DropIndex
DROP INDEX "user_contacts_userId_type_value_key";

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN "familyId" UUID,
ADD COLUMN "lastUsedAt" TIMESTAMPTZ(3),
ADD COLUMN "userAgent" TEXT;

UPDATE "sessions" SET "familyId" = "id" WHERE "familyId" IS NULL;
ALTER TABLE "sessions" ALTER COLUMN "familyId" SET NOT NULL;

-- AlterTable
ALTER TABLE "user_addresses" ADD COLUMN     "deliveryInstructions" TEXT,
ADD COLUMN     "fullName" TEXT,
ADD COLUMN     "line2" TEXT,
ADD COLUMN     "phone" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "firstName" TEXT,
ADD COLUMN     "lastName" TEXT,
ADD COLUMN     "profileImageUrl" TEXT,
ADD COLUMN     "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "identity_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "contactId" UUID,
    "purpose" "IdentityTokenPurpose" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identity_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "identity_tokens_tokenHash_key" ON "identity_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "identity_tokens_userId_purpose_expiresAt_idx" ON "identity_tokens"("userId", "purpose", "expiresAt");

-- CreateIndex
CREATE INDEX "identity_tokens_contactId_purpose_expiresAt_idx" ON "identity_tokens"("contactId", "purpose", "expiresAt");

-- CreateIndex
CREATE INDEX "sessions_familyId_revokedAt_idx" ON "sessions"("familyId", "revokedAt");

UPDATE "user_contacts" SET "value" = LOWER(BTRIM("value")) WHERE "type" = 'EMAIL';

-- CreateIndex
CREATE UNIQUE INDEX "user_contacts_type_value_key" ON "user_contacts"("type", "value");

-- Prisma cannot express partial unique indexes; these enforce per-type primary and single default invariants.
CREATE UNIQUE INDEX "user_contacts_email_normalized_key"
    ON "user_contacts" (LOWER("value")) WHERE "type" = 'EMAIL';
CREATE UNIQUE INDEX "user_contacts_one_primary_per_type_key"
    ON "user_contacts" ("userId", "type") WHERE "isPrimary" = true;
CREATE UNIQUE INDEX "user_addresses_one_default_per_user_key"
    ON "user_addresses" ("userId") WHERE "isDefault" = true;

-- AddForeignKey
ALTER TABLE "identity_tokens" ADD CONSTRAINT "identity_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_tokens" ADD CONSTRAINT "identity_tokens_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "user_contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
