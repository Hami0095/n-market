-- Align the orders columns with the Prisma schema.
--
-- 20261222000001_order_checkout_fields added these columns in snake_case, but
-- the Order model declares them in camelCase with no @map, and the rest of the
-- table (createdAt, customerId, updatedAt) is camelCase. Prisma therefore
-- queried columns that did not exist and every order placement failed with
-- "The column `paymentMethod` does not exist in the current database".
--
-- Renaming is safe: these columns are additive and the table holds no rows.
-- The seven single-word columns that migration added (reference, subtotal,
-- discount, city, province, phone, email) already match and are left alone.
ALTER TABLE "orders" RENAME COLUMN "payment_method" TO "paymentMethod";
ALTER TABLE "orders" RENAME COLUMN "delivery_fee" TO "deliveryFee";
ALTER TABLE "orders" RENAME COLUMN "platform_fee" TO "platformFee";
ALTER TABLE "orders" RENAME COLUMN "full_name" TO "fullName";
ALTER TABLE "orders" RENAME COLUMN "address_line1" TO "addressLine1";
ALTER TABLE "orders" RENAME COLUMN "address_line2" TO "addressLine2";
ALTER TABLE "orders" RENAME COLUMN "postal_code" TO "postalCode";
ALTER TABLE "orders" RENAME COLUMN "delivery_instructions" TO "deliveryInstructions";
ALTER TABLE "orders" RENAME COLUMN "cancelled_reason" TO "cancelledReason";
ALTER TABLE "orders" RENAME COLUMN "cancelled_at" TO "cancelledAt";
