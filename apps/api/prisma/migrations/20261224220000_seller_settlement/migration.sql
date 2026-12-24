-- Settlement: what a seller pays, and the weekly run that bills them.
--
-- A payment reduces the receivable only once it is confirmed. A payment
-- somebody has told us about is not money, and marking a seller paid on the
-- strength of a claim is how a platform loses its fee quietly.
--
-- See docs/payments/SETTLEMENT_FLOW.md.

-- ---------------------------------------------------------------------------
-- The scaffold's placeholder settlement table.
--
-- Dropped, not migrated: it held (sellerId, amount, status) with a float-free
-- Decimal and no period, no currency and no link to anything. No code reads it
-- and it has no rows. Keeping it alongside the real one would leave two tables
-- called settlements, one of them a lie.
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS "settlements";

CREATE TYPE "SellerPaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'MOBILE_WALLET', 'WRITE_OFF');
CREATE TYPE "SellerPaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');
CREATE TYPE "SettlementRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

-- ---------------------------------------------------------------------------
-- settlements: one weekly billing run
-- ---------------------------------------------------------------------------

CREATE TABLE "settlements" (
    "id" UUID NOT NULL,
    "periodStart" TIMESTAMPTZ(3) NOT NULL,
    "periodEnd" TIMESTAMPTZ(3) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PKR',
    "status" "SettlementRunStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),
    "failureReason" TEXT,
    "storeCount" INTEGER NOT NULL DEFAULT 0,
    "invoiceCount" INTEGER NOT NULL DEFAULT 0,
    "billedMinor" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- One run a week a currency. This index, not a flag in the job, is what stops
-- a retried run billing the same week twice.
CREATE UNIQUE INDEX "settlements_periodStart_periodEnd_currency_key"
    ON "settlements"("periodStart", "periodEnd", "currency");
CREATE INDEX "settlements_status_idx" ON "settlements"("status");

ALTER TABLE "settlements"
    ADD CONSTRAINT "settlements_period_ordered"
    CHECK ("periodEnd" > "periodStart");

ALTER TABLE "settlements"
    ADD CONSTRAINT "settlements_counts_non_negative"
    CHECK ("storeCount" >= 0 AND "invoiceCount" >= 0);

-- A run that says it failed says why, and a run that says it finished has a
-- time. Either is the first question anybody asks of a billing job.
ALTER TABLE "settlements"
    ADD CONSTRAINT "settlements_outcome_explained"
    CHECK (
        ("status" = 'FAILED' AND "failureReason" IS NOT NULL)
        OR ("status" = 'COMPLETED' AND "completedAt" IS NOT NULL)
        OR ("status" = 'RUNNING')
    );

-- ---------------------------------------------------------------------------
-- seller_invoices gains the run that produced it
-- ---------------------------------------------------------------------------

ALTER TABLE "seller_invoices" ADD COLUMN "settlementId" UUID;

ALTER TABLE "seller_invoices"
    ADD CONSTRAINT "seller_invoices_settlementId_fkey"
    FOREIGN KEY ("settlementId") REFERENCES "settlements"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "seller_invoices_settlementId_idx" ON "seller_invoices"("settlementId");

-- The restatement guard predates this column and lists the fields it protects
-- by name, so it already permits this one to be set on an issued invoice. That
-- is deliberate: which run produced an invoice is bookkeeping about the job,
-- not a figure the seller was told.

-- ---------------------------------------------------------------------------
-- seller_payments
-- ---------------------------------------------------------------------------

CREATE TABLE "seller_payments" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "reference" VARCHAR(64) NOT NULL,
    "method" "SellerPaymentMethod" NOT NULL,
    "status" "SellerPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "currency" VARCHAR(3) NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "confirmedAt" TIMESTAMPTZ(3),
    "confirmedBy" UUID,
    "rejectedAt" TIMESTAMPTZ(3),
    "rejectionReason" TEXT,
    "externalReference" VARCHAR(128),
    "note" TEXT,
    "ledgerTransactionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seller_payments_pkey" PRIMARY KEY ("id")
);

-- Unique, so the same deposit cannot be banked twice under one reference.
CREATE UNIQUE INDEX "seller_payments_reference_key" ON "seller_payments"("reference");
CREATE UNIQUE INDEX "seller_payments_ledgerTransactionId_key"
    ON "seller_payments"("ledgerTransactionId");
CREATE INDEX "seller_payments_storeId_status_idx" ON "seller_payments"("storeId", "status");
CREATE INDEX "seller_payments_receivedAt_idx" ON "seller_payments"("receivedAt");

ALTER TABLE "seller_payments"
    ADD CONSTRAINT "seller_payments_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "seller_billing_profiles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Restricted: a posting is immutable, and losing the link between a confirmed
-- payment and the posting that recorded it would leave money nobody can trace.
ALTER TABLE "seller_payments"
    ADD CONSTRAINT "seller_payments_ledgerTransactionId_fkey"
    FOREIGN KEY ("ledgerTransactionId") REFERENCES "ledger_transactions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- A payment is money that moved. Zero is not a payment, and a negative one is
-- a refund, which goes through the ledger as a reversal instead.
ALTER TABLE "seller_payments"
    ADD CONSTRAINT "seller_payments_amount_positive"
    CHECK ("amountMinor" > 0);

-- A confirmed payment has been checked by somebody and recorded in the books.
-- Without the posting it is a seller credited in the interface and still owing
-- in the ledger, which is the exact discrepancy this phase exists to prevent.
ALTER TABLE "seller_payments"
    ADD CONSTRAINT "seller_payments_confirmed_is_recorded"
    CHECK (
        ("status" = 'CONFIRMED' AND "confirmedAt" IS NOT NULL AND "ledgerTransactionId" IS NOT NULL)
        OR ("status" <> 'CONFIRMED')
    );

ALTER TABLE "seller_payments"
    ADD CONSTRAINT "seller_payments_rejected_has_reason"
    CHECK (
        ("status" = 'REJECTED' AND "rejectedAt" IS NOT NULL AND "rejectionReason" IS NOT NULL)
        OR ("status" <> 'REJECTED')
    );

-- A payment is never both taken and refused.
ALTER TABLE "seller_payments"
    ADD CONSTRAINT "seller_payments_not_both_outcomes"
    CHECK ("confirmedAt" IS NULL OR "rejectedAt" IS NULL);

-- ---------------------------------------------------------------------------
-- seller_payment_allocations
-- ---------------------------------------------------------------------------

CREATE TABLE "seller_payment_allocations" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seller_payment_allocations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "seller_payment_allocations_paymentId_invoiceId_key"
    ON "seller_payment_allocations"("paymentId", "invoiceId");
CREATE INDEX "seller_payment_allocations_invoiceId_idx"
    ON "seller_payment_allocations"("invoiceId");

ALTER TABLE "seller_payment_allocations"
    ADD CONSTRAINT "seller_payment_allocations_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "seller_payments"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Restricted: an invoice that has been paid against cannot be deleted out from
-- under the payment that settled it.
ALTER TABLE "seller_payment_allocations"
    ADD CONSTRAINT "seller_payment_allocations_invoiceId_fkey"
    FOREIGN KEY ("invoiceId") REFERENCES "seller_invoices"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "seller_payment_allocations"
    ADD CONSTRAINT "seller_payment_allocations_amount_positive"
    CHECK ("amountMinor" > 0);

-- ---------------------------------------------------------------------------
-- A payment cannot be spread further than it goes
--
-- Checked after every write, on the payment as a whole rather than one row at
-- a time, because the sum is the thing that has to hold.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION seller_payment_allocation_within_payment() RETURNS TRIGGER AS $$
DECLARE
    payment_id UUID;
    allocated BIGINT;
    paid BIGINT;
    payment_reference VARCHAR(64);
BEGIN
    payment_id := COALESCE(NEW."paymentId", OLD."paymentId");

    SELECT COALESCE(SUM("amountMinor"), 0) INTO allocated
      FROM "seller_payment_allocations" WHERE "paymentId" = payment_id;

    SELECT "amountMinor", "reference" INTO paid, payment_reference
      FROM "seller_payments" WHERE "id" = payment_id;

    IF paid IS NOT NULL AND allocated > paid THEN
        RAISE EXCEPTION
            'payment % is % but % has been allocated from it',
            payment_reference, paid, allocated
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "seller_payment_allocations_within_payment"
    AFTER INSERT OR UPDATE ON "seller_payment_allocations"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION seller_payment_allocation_within_payment();

-- ---------------------------------------------------------------------------
-- An invoice cannot be paid more than its own charge
--
-- Allocated against `subtotalMinor`, never `totalMinor`: the carried-forward
-- part of a total restates earlier invoices, and allowing it to be paid here
-- would settle the same debt twice and leave the books short.
--
-- A credit period — one whose own lines come to less than nothing — can take
-- no allocation at all; the seller is owed, not owing.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION seller_payment_allocation_within_invoice() RETURNS TRIGGER AS $$
DECLARE
    invoice_id UUID;
    allocated BIGINT;
    own_charge BIGINT;
    invoice_number VARCHAR(40);
BEGIN
    invoice_id := COALESCE(NEW."invoiceId", OLD."invoiceId");

    SELECT COALESCE(SUM("amountMinor"), 0) INTO allocated
      FROM "seller_payment_allocations" a
      JOIN "seller_payments" p ON p."id" = a."paymentId"
     WHERE a."invoiceId" = invoice_id
       AND p."status" <> 'REJECTED';

    SELECT "subtotalMinor", "number" INTO own_charge, invoice_number
      FROM "seller_invoices" WHERE "id" = invoice_id;

    IF own_charge IS NOT NULL AND allocated > GREATEST(own_charge, 0) THEN
        RAISE EXCEPTION
            'invoice % is owed % for its own period but % has been allocated to it',
            invoice_number, GREATEST(own_charge, 0), allocated
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "seller_payment_allocations_within_invoice"
    AFTER INSERT OR UPDATE ON "seller_payment_allocations"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION seller_payment_allocation_within_invoice();

-- ---------------------------------------------------------------------------
-- A confirmed payment is immutable in its money, and its allocations are fixed
--
-- Same rule as an issued invoice, for the same reason: somebody has been told
-- this money was received and applied. A mistake is corrected by a reversing
-- posting and a fresh payment, not by editing the record of the old one.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION seller_payment_refuse_restatement() RETURNS TRIGGER AS $$
BEGIN
    IF OLD."status" = 'CONFIRMED' AND (
        NEW."amountMinor" <> OLD."amountMinor"
        OR NEW."currency" <> OLD."currency"
        OR NEW."method" <> OLD."method"
        OR NEW."status" <> OLD."status"
        OR NEW."receivedAt" <> OLD."receivedAt"
        OR COALESCE(NEW."ledgerTransactionId", '00000000-0000-0000-0000-000000000000'::uuid)
           <> COALESCE(OLD."ledgerTransactionId", '00000000-0000-0000-0000-000000000000'::uuid)
    ) THEN
        RAISE EXCEPTION
            'payment % has been confirmed: reverse it and record another rather than restating it',
            OLD."reference"
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "seller_payments_no_restatement"
    BEFORE UPDATE ON "seller_payments"
    FOR EACH ROW EXECUTE FUNCTION seller_payment_refuse_restatement();

CREATE OR REPLACE FUNCTION seller_payment_allocation_refuse_change() RETURNS TRIGGER AS $$
DECLARE
    payment_status "SellerPaymentStatus";
    payment_id UUID;
BEGIN
    payment_id := COALESCE(NEW."paymentId", OLD."paymentId");
    SELECT "status" INTO payment_status
      FROM "seller_payments" WHERE "id" = payment_id;

    IF payment_status = 'CONFIRMED' THEN
        RAISE EXCEPTION
            'the allocations of a confirmed payment are fixed, so % is not allowed: reverse the payment instead',
            TG_OP
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "seller_payment_allocations_frozen_once_confirmed"
    BEFORE INSERT OR UPDATE OR DELETE ON "seller_payment_allocations"
    FOR EACH ROW EXECUTE FUNCTION seller_payment_allocation_refuse_change();
