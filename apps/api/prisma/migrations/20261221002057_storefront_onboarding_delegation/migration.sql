-- CreateEnum
CREATE TYPE "StorefrontThemePreset" AS ENUM ('MINIMAL_LUXURY', 'FASHION_EDITORIAL', 'STREETWEAR_BOLD', 'MODERN_COLORFUL', 'CLEAN_TECH');

-- CreateEnum
CREATE TYPE "StorefrontFontPreset" AS ENUM ('DEFAULT', 'GROTESK', 'EDITORIAL_SERIF', 'TECH_MONO');

-- CreateEnum
CREATE TYPE "SellerOnboardingStep" AS ENUM ('BUSINESS', 'BRAND', 'CATALOGUE', 'REVIEW', 'COMPLETE');

-- CreateEnum
CREATE TYPE "AssistanceRequestStatus" AS ENUM ('REQUESTED', 'ACKNOWLEDGED', 'AWAITING_ACCESS', 'IN_PROGRESS', 'AWAITING_SELLER_REVIEW', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DelegatedPermission" AS ENUM ('STORE_PROFILE_EDIT', 'STORE_BRANDING_EDIT', 'STORE_THEME_MANAGE', 'STORE_HOMEPAGE_MANAGE', 'PRODUCT_CREATE', 'PRODUCT_EDIT', 'PRODUCT_IMAGE_MANAGE', 'CATALOGUE_MANAGE');

-- CreateEnum
CREATE TYPE "DelegatedAccessStatus" AS ENUM ('REQUESTED', 'GRANTED', 'DECLINED', 'REVOKED', 'EXPIRED');

-- CreateTable
CREATE TABLE "storefront_configs" (
    "id" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "draftTheme" JSONB NOT NULL,
    "draftHomepage" JSONB NOT NULL,
    "publishedTheme" JSONB,
    "publishedHomepage" JSONB,
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "storefront_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seller_onboarding_progress" (
    "id" UUID NOT NULL,
    "sellerProfileId" UUID NOT NULL,
    "step" "SellerOnboardingStep" NOT NULL DEFAULT 'BUSINESS',
    "data" JSONB NOT NULL DEFAULT '{}',
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seller_onboarding_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seller_assistance_requests" (
    "id" UUID NOT NULL,
    "sellerProfileId" UUID NOT NULL,
    "storeId" UUID,
    "status" "AssistanceRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "note" TEXT,
    "assignedAdminId" UUID,
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seller_assistance_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delegated_access_grants" (
    "id" UUID NOT NULL,
    "sellerProfileId" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "assistanceRequestId" UUID,
    "requestedPermissions" "DelegatedPermission"[],
    "grantedPermissions" "DelegatedPermission"[],
    "status" "DelegatedAccessStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT,
    "grantedAt" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "delegated_access_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "storefront_configs_storeId_key" ON "storefront_configs"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "seller_onboarding_progress_sellerProfileId_key" ON "seller_onboarding_progress"("sellerProfileId");

-- CreateIndex
CREATE INDEX "seller_assistance_requests_status_createdAt_idx" ON "seller_assistance_requests"("status", "createdAt");

-- CreateIndex
CREATE INDEX "seller_assistance_requests_sellerProfileId_idx" ON "seller_assistance_requests"("sellerProfileId");

-- CreateIndex
CREATE INDEX "delegated_access_grants_sellerProfileId_status_idx" ON "delegated_access_grants"("sellerProfileId", "status");

-- CreateIndex
CREATE INDEX "delegated_access_grants_adminId_status_idx" ON "delegated_access_grants"("adminId", "status");

-- AddForeignKey
ALTER TABLE "storefront_configs" ADD CONSTRAINT "storefront_configs_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_onboarding_progress" ADD CONSTRAINT "seller_onboarding_progress_sellerProfileId_fkey" FOREIGN KEY ("sellerProfileId") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_assistance_requests" ADD CONSTRAINT "seller_assistance_requests_sellerProfileId_fkey" FOREIGN KEY ("sellerProfileId") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_assistance_requests" ADD CONSTRAINT "seller_assistance_requests_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_assistance_requests" ADD CONSTRAINT "seller_assistance_requests_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delegated_access_grants" ADD CONSTRAINT "delegated_access_grants_sellerProfileId_fkey" FOREIGN KEY ("sellerProfileId") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delegated_access_grants" ADD CONSTRAINT "delegated_access_grants_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delegated_access_grants" ADD CONSTRAINT "delegated_access_grants_assistanceRequestId_fkey" FOREIGN KEY ("assistanceRequestId") REFERENCES "seller_assistance_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
