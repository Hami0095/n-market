-- Payouts, stored instruments, consent and the billing audit trail.
--
-- A payout is marked paid only on authoritative provider confirmation, never
-- because an instruction was accepted. The tables enforce that rather than
-- trusting the service to.
--
-- See docs/payments/PROVIDER_INTEGRATION.md and docs/payments/SECURITY.md.

CREATE TYPE "SellerPayoutStatus" AS ENUM ('PENDING', 'INSTRUCTED', 'PAID', 'FAILED', 'CANCELLED');
CREATE TYPE "SavedPaymentMethodStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'REVOKED');
CREATE TYPE "BillingConsentKind" AS ENUM ('FEE_SCHEDULE', 'SETTLEMENT_TERMS', 'RECURRING_CHARGE');

-- ---------------------------------------------------------------------------
-- seller_payouts
-- ---------------------------------------------------------------------------

CREATE TABLE "seller_payouts" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "reference" VARCHAR(64) NOT NULL,
    "status" "SellerPayoutStatus" NOT NULL DEFAULT 'PENDING',
    "currency" VARCHAR(3) NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "providerName" VARCHAR(64),
    "providerRecipientId" VARCHAR(128),
    "providerReference" VARCHAR(128),
    "rail" VARCHAR(32),
    "instructedAt" TIMESTAMPTZ(3),
    "confirmedAt" TIMESTAMPTZ(3),
    "failedAt" TIMESTAMPTZ(3),
    "failureReason" TEXT,
    "cancelledAt" TIMESTAMPTZ(3),
    "clearingTransactionId" UUID,
    "paidTransactionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seller_payouts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "seller_payouts_reference_key" ON "seller_payouts"("reference");
CREATE UNIQUE INDEX "seller_payouts_clearingTransactionId_key" ON "seller_payouts"("clearingTransactionId");
CREATE UNIQUE INDEX "seller_payouts_paidTransactionId_key" ON "seller_payouts"("paidTransactionId");
CREATE INDEX "seller_payouts_storeId_status_idx" ON "seller_payouts"("storeId", "status");

ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "seller_billing_profiles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_clearingTransactionId_fkey"
    FOREIGN KEY ("clearingTransactionId") REFERENCES "ledger_transactions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_paidTransactionId_fkey"
    FOREIGN KEY ("paidTransactionId") REFERENCES "ledger_transactions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_amount_positive"
    CHECK ("amountMinor" > 0);

-- The rule the brief is most emphatic about, written where it cannot be
-- bypassed: a payout is PAID only with a provider reference and a confirmation
-- time behind it. Accepting an instruction is not being paid, and a seller
-- marked paid on an acceptance is a seller chasing money that never left.
ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_paid_is_confirmed"
    CHECK (
        ("status" = 'PAID' AND "confirmedAt" IS NOT NULL
            AND "providerReference" IS NOT NULL
            AND "paidTransactionId" IS NOT NULL)
        OR ("status" <> 'PAID')
    );

-- An instructed payout has been sent somewhere and is sitting in clearing.
ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_instructed_is_cleared"
    CHECK (
        ("status" = 'INSTRUCTED' AND "instructedAt" IS NOT NULL
            AND "clearingTransactionId" IS NOT NULL)
        OR ("status" <> 'INSTRUCTED')
    );

ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_failed_has_reason"
    CHECK (
        ("status" = 'FAILED' AND "failedAt" IS NOT NULL AND "failureReason" IS NOT NULL)
        OR ("status" <> 'FAILED')
    );

-- Never both. A payout that reads as paid and failed at once is the state
-- nobody can reconcile.
ALTER TABLE "seller_payouts"
    ADD CONSTRAINT "seller_payouts_one_outcome"
    CHECK (
        ("confirmedAt" IS NOT NULL)::int
        + ("failedAt" IS NOT NULL)::int
        + ("cancelledAt" IS NOT NULL)::int <= 1
    );

-- Paid money cannot be restated or un-paid.
CREATE OR REPLACE FUNCTION seller_payout_refuse_restatement() RETURNS TRIGGER AS $$
BEGIN
    IF OLD."status" = 'PAID' AND (
        NEW."amountMinor" <> OLD."amountMinor"
        OR NEW."currency" <> OLD."currency"
        OR NEW."status" <> OLD."status"
        OR COALESCE(NEW."providerReference", '') <> COALESCE(OLD."providerReference", '')
    ) THEN
        RAISE EXCEPTION
            'payout % has been paid: reverse it and instruct another rather than restating it',
            OLD."reference"
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "seller_payouts_no_restatement"
    BEFORE UPDATE ON "seller_payouts"
    FOR EACH ROW EXECUTE FUNCTION seller_payout_refuse_restatement();

-- ---------------------------------------------------------------------------
-- saved_payment_methods
--
-- Holds no credential: a provider token, a brand and four digits. There is no
-- column here a card number, a CVV or an account number could go in, which is
-- the only reliable way to guarantee none ever does.
-- ---------------------------------------------------------------------------

CREATE TABLE "saved_payment_methods" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "providerMethodId" VARCHAR(128) NOT NULL,
    "brand" VARCHAR(32),
    "last4" VARCHAR(4),
    "expiryMonth" INTEGER,
    "expiryYear" INTEGER,
    "status" "SavedPaymentMethodStatus" NOT NULL DEFAULT 'ACTIVE',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "saved_payment_methods_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "saved_payment_methods_provider_providerMethodId_key"
    ON "saved_payment_methods"("provider", "providerMethodId");
CREATE INDEX "saved_payment_methods_storeId_status_idx"
    ON "saved_payment_methods"("storeId", "status");

ALTER TABLE "saved_payment_methods"
    ADD CONSTRAINT "saved_payment_methods_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "seller_billing_profiles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Four digits, and digits only. A column that accepted sixteen would one day
-- hold sixteen.
ALTER TABLE "saved_payment_methods"
    ADD CONSTRAINT "saved_payment_methods_last4_is_four_digits"
    CHECK ("last4" IS NULL OR "last4" ~ '^[0-9]{4}$');

ALTER TABLE "saved_payment_methods"
    ADD CONSTRAINT "saved_payment_methods_expiry_sane"
    CHECK (
        ("expiryMonth" IS NULL OR ("expiryMonth" BETWEEN 1 AND 12))
        AND ("expiryYear" IS NULL OR ("expiryYear" BETWEEN 2000 AND 2100))
    );

ALTER TABLE "saved_payment_methods"
    ADD CONSTRAINT "saved_payment_methods_revoked_has_date"
    CHECK (
        ("status" = 'REVOKED' AND "revokedAt" IS NOT NULL)
        OR ("status" <> 'REVOKED')
    );

-- One default instrument a store. Partial, because PostgreSQL treats every
-- `false` as distinct from the others but not from itself in a plain index.
CREATE UNIQUE INDEX "saved_payment_methods_one_default_per_store"
    ON "saved_payment_methods"("storeId")
    WHERE "isDefault" = true AND "status" = 'ACTIVE';

-- ---------------------------------------------------------------------------
-- billing_consents
-- ---------------------------------------------------------------------------

CREATE TABLE "billing_consents" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "kind" "BillingConsentKind" NOT NULL,
    "documentVersion" VARCHAR(32) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3) NOT NULL,
    "withdrawnAt" TIMESTAMPTZ(3),
    "acceptedBy" UUID,
    "ipAddress" VARCHAR(64),
    "userAgent" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_consents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "billing_consents_storeId_kind_idx" ON "billing_consents"("storeId", "kind");

ALTER TABLE "billing_consents"
    ADD CONSTRAINT "billing_consents_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "seller_billing_profiles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "billing_consents"
    ADD CONSTRAINT "billing_consents_withdrawn_after_accepted"
    CHECK ("withdrawnAt" IS NULL OR "withdrawnAt" >= "acceptedAt");

-- Consent is evidence. Withdrawal is a new fact recorded on the row; what was
-- agreed, and when, and to which version, is not editable.
CREATE OR REPLACE FUNCTION billing_consent_refuse_restatement() RETURNS TRIGGER AS $$
BEGIN
    IF NEW."kind" <> OLD."kind"
        OR NEW."documentVersion" <> OLD."documentVersion"
        OR NEW."acceptedAt" <> OLD."acceptedAt"
        OR COALESCE(NEW."acceptedBy", '00000000-0000-0000-0000-000000000000'::uuid)
           <> COALESCE(OLD."acceptedBy", '00000000-0000-0000-0000-000000000000'::uuid)
    THEN
        RAISE EXCEPTION
            'a consent record states what was agreed and cannot be restated; record a new one'
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "billing_consents_no_restatement"
    BEFORE UPDATE ON "billing_consents"
    FOR EACH ROW EXECUTE FUNCTION billing_consent_refuse_restatement();

-- ---------------------------------------------------------------------------
-- billing_events
--
-- Append-only. A billing history that can be edited is not a history.
-- `notifiedAt` is the one thing that may change, because it is not part of
-- what happened — it records that somebody was told.
-- ---------------------------------------------------------------------------

CREATE TABLE "billing_events" (
    "id" UUID NOT NULL,
    "storeId" UUID,
    "kind" VARCHAR(64) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,
    "payload" JSONB,
    "actorId" UUID,
    "notifiedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "billing_events_storeId_occurredAt_idx" ON "billing_events"("storeId", "occurredAt");
CREATE INDEX "billing_events_kind_occurredAt_idx" ON "billing_events"("kind", "occurredAt");
CREATE INDEX "billing_events_notifiedAt_idx" ON "billing_events"("notifiedAt");

CREATE OR REPLACE FUNCTION billing_event_append_only() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'billing events are append-only and cannot be deleted'
            USING ERRCODE = 'restrict_violation';
    END IF;

    IF NEW."kind" <> OLD."kind"
        OR NEW."occurredAt" <> OLD."occurredAt"
        OR NEW."payload" IS DISTINCT FROM OLD."payload"
        OR NEW."storeId" IS DISTINCT FROM OLD."storeId"
    THEN
        RAISE EXCEPTION
            'a billing event records what happened; only notifiedAt may change'
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "billing_events_append_only"
    BEFORE UPDATE OR DELETE ON "billing_events"
    FOR EACH ROW EXECUTE FUNCTION billing_event_append_only();
