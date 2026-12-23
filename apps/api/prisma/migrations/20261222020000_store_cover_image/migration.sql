-- A store's cover banner.
--
-- `coverImageUrl` has been in the public contract and in the seller portal's
-- upload UI since the storefront work, but there was no column to hold it, so
-- three read paths returned a hardcoded null and a seller's uploaded cover had
-- nowhere to go. Nullable, with no default: a shop without a banner has none,
-- rather than one the platform chose for it.
ALTER TABLE "stores" ADD COLUMN "coverImageUrl" TEXT;
