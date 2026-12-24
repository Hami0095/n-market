-- Seller billing profiles, invoices and invoice lines.
--
-- Additive. No existing table, column or row is touched.
--
-- An invoice states what the ledger already holds; it does not post. The
-- receivable was recognised when the delivery was confirmed.

CREATE TYPE "SellerBillingStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "SellerInvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'VOID');

CREATE TABLE "seller_billing_profiles" (
    "id" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "legalName" TEXT NOT NULL,
    "taxId" VARCHAR(64),
    "billingEmail" TEXT,
    "billingPhone" TEXT,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PKR',
    "settlementWeekday" INTEGER NOT NULL DEFAULT 1,
    "gracePeriodDays" INTEGER NOT NULL DEFAULT 7,
    "creditLimitMinor" BIGINT NOT NULL DEFAULT 0,
    "netSettlementEnabled" BOOLEAN NOT NULL DEFAULT false,
    "status" "SellerBillingStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "seller_billing_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "seller_billing_profiles_storeId_key"
    ON "seller_billing_profiles"("storeId");

ALTER TABLE "seller_billing_profiles"
    ADD CONSTRAINT "seller_billing_profiles_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "stores"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- 1 = Monday through 7 = Sunday, ISO-8601.
ALTER TABLE "seller_billing_profiles"
    ADD CONSTRAINT "seller_billing_profiles_weekday_range"
    CHECK ("settlementWeekday" BETWEEN 1 AND 7);

-- A grace period and a credit limit are both non-negative. A negative grace
-- period would make an invoice overdue before it was issued.
ALTER TABLE "seller_billing_profiles"
    ADD CONSTRAINT "seller_billing_profiles_grace_non_negative"
    CHECK ("gracePeriodDays" >= 0);

ALTER TABLE "seller_billing_profiles"
    ADD CONSTRAINT "seller_billing_profiles_credit_limit_non_negative"
    CHECK ("creditLimitMinor" >= 0);

CREATE TABLE "seller_invoices" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "number" VARCHAR(40) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "periodStart" TIMESTAMPTZ(3) NOT NULL,
    "periodEnd" TIMESTAMPTZ(3) NOT NULL,
    "status" "SellerInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issuedAt" TIMESTAMPTZ(3),
    "dueAt" TIMESTAMPTZ(3),
    "voidedAt" TIMESTAMPTZ(3),
    "voidReason" TEXT,
    "subtotalMinor" BIGINT NOT NULL,
    "carriedForwardMinor" BIGINT NOT NULL DEFAULT 0,
    "totalMinor" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "seller_invoices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "seller_invoices_number_key" ON "seller_invoices"("number");
CREATE INDEX "seller_invoices_storeId_status_idx"
    ON "seller_invoices"("storeId", "status");

-- One invoice per store per period, so drafting the same period twice updates
-- the existing one rather than billing it again.
CREATE UNIQUE INDEX "seller_invoices_storeId_periodStart_periodEnd_key"
    ON "seller_invoices"("storeId", "periodStart", "periodEnd");

ALTER TABLE "seller_invoices"
    ADD CONSTRAINT "seller_invoices_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "seller_billing_profiles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- A period runs forwards.
ALTER TABLE "seller_invoices"
    ADD CONSTRAINT "seller_invoices_period_ordered"
    CHECK ("periodEnd" > "periodStart");

-- The total is the period's own charges plus what was carried forward. Checked
-- here because an invoice whose parts do not add up to its total is the one
-- thing a seller will notice and cannot be argued out of.
ALTER TABLE "seller_invoices"
    ADD CONSTRAINT "seller_invoices_total_adds_up"
    CHECK ("totalMinor" = "subtotalMinor" + "carriedForwardMinor");

-- An issued invoice has a date; a draft does not.
ALTER TABLE "seller_invoices"
    ADD CONSTRAINT "seller_invoices_issued_has_date"
    CHECK (
        ("status" = 'ISSUED' AND "issuedAt" IS NOT NULL AND "dueAt" IS NOT NULL)
        OR ("status" <> 'ISSUED')
    );

ALTER TABLE "seller_invoices"
    ADD CONSTRAINT "seller_invoices_void_has_reason"
    CHECK (
        ("status" = 'VOID' AND "voidedAt" IS NOT NULL AND "voidReason" IS NOT NULL)
        OR ("status" <> 'VOID')
    );

CREATE TABLE "seller_invoice_lines" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "sellerOrderId" UUID,
    "ledgerTransactionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "seller_invoice_lines_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "seller_invoice_lines_invoiceId_idx"
    ON "seller_invoice_lines"("invoiceId");

-- A ledger transaction appears on at most one invoice, ever. This is what
-- makes drafting repeatable and stops one period's charges being billed twice.
CREATE UNIQUE INDEX "seller_invoice_lines_ledgerTransactionId_key"
    ON "seller_invoice_lines"("ledgerTransactionId");

ALTER TABLE "seller_invoice_lines"
    ADD CONSTRAINT "seller_invoice_lines_invoiceId_fkey"
    FOREIGN KEY ("invoiceId") REFERENCES "seller_invoices"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "seller_invoice_lines"
    ADD CONSTRAINT "seller_invoice_lines_ledgerTransactionId_fkey"
    FOREIGN KEY ("ledgerTransactionId") REFERENCES "ledger_transactions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- A line states something. A zero line is noise on a statement a seller has to
-- read and reconcile.
ALTER TABLE "seller_invoice_lines"
    ADD CONSTRAINT "seller_invoice_lines_amount_not_zero"
    CHECK ("amountMinor" <> 0);

-- ---------------------------------------------------------------------------
-- An issued invoice is immutable in everything but its settlement.
--
-- A seller has been told what they owe. Changing the figures afterwards, as
-- opposed to voiding the invoice and issuing another, leaves them holding a
-- statement that no longer matches the record. Status, settlement dates and
-- the void reason may still change; the money and the period may not.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION seller_invoice_refuse_restatement() RETURNS TRIGGER AS $$
BEGIN
    IF OLD."status" = 'ISSUED' AND (
        NEW."subtotalMinor" <> OLD."subtotalMinor"
        OR NEW."carriedForwardMinor" <> OLD."carriedForwardMinor"
        OR NEW."totalMinor" <> OLD."totalMinor"
        OR NEW."periodStart" <> OLD."periodStart"
        OR NEW."periodEnd" <> OLD."periodEnd"
        OR NEW."currency" <> OLD."currency"
    ) THEN
        RAISE EXCEPTION
            'invoice % has been issued: void it and issue another rather than restating it',
            OLD."number"
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "seller_invoices_no_restatement"
    BEFORE UPDATE ON "seller_invoices"
    FOR EACH ROW EXECUTE FUNCTION seller_invoice_refuse_restatement();

-- Lines of an issued invoice cannot be added, changed or removed at all.
CREATE OR REPLACE FUNCTION seller_invoice_line_refuse_change() RETURNS TRIGGER AS $$
DECLARE
    invoice_status "SellerInvoiceStatus";
    invoice_id UUID;
BEGIN
    invoice_id := COALESCE(NEW."invoiceId", OLD."invoiceId");
    SELECT "status" INTO invoice_status
      FROM "seller_invoices" WHERE "id" = invoice_id;

    IF invoice_status = 'ISSUED' THEN
        RAISE EXCEPTION
            'the lines of an issued invoice cannot be %d: void it and issue another',
            TG_OP
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "seller_invoice_lines_frozen_once_issued"
    BEFORE INSERT OR UPDATE OR DELETE ON "seller_invoice_lines"
    FOR EACH ROW EXECUTE FUNCTION seller_invoice_line_refuse_change();
