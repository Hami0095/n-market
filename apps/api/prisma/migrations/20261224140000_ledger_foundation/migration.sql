-- Double-entry ledger foundation.
--
-- Adds only. No existing table, column or row is touched.

CREATE TYPE "LedgerAccountKind" AS ENUM ('ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE', 'EQUITY');
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL,
    "code" VARCHAR(48) NOT NULL,
    "kind" "LedgerAccountKind" NOT NULL,
    "normal" "LedgerDirection" NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "storeId" UUID,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ledger_accounts_storeId_code_idx" ON "ledger_accounts"("storeId", "code");

-- One account per code per currency per scope. Two partial indexes because
-- PostgreSQL treats NULLs as distinct in a plain unique index, which would let
-- the platform-wide rows be duplicated without complaint.
CREATE UNIQUE INDEX "ledger_accounts_seller_scope_key"
    ON "ledger_accounts"("code", "currency", "storeId")
    WHERE "storeId" IS NOT NULL;

CREATE UNIQUE INDEX "ledger_accounts_platform_scope_key"
    ON "ledger_accounts"("code", "currency")
    WHERE "storeId" IS NULL;

CREATE TABLE "ledger_transactions" (
    "id" UUID NOT NULL,
    "idempotencyKey" VARCHAR(200) NOT NULL,
    "kind" VARCHAR(64) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,
    "postedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "reversesId" UUID,
    CONSTRAINT "ledger_transactions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ledger_transactions_idempotencyKey_key" ON "ledger_transactions"("idempotencyKey");
CREATE UNIQUE INDEX "ledger_transactions_reversesId_key" ON "ledger_transactions"("reversesId");
CREATE INDEX "ledger_transactions_kind_occurredAt_idx" ON "ledger_transactions"("kind", "occurredAt");
CREATE INDEX "ledger_transactions_occurredAt_idx" ON "ledger_transactions"("occurredAt");

ALTER TABLE "ledger_transactions"
    ADD CONSTRAINT "ledger_transactions_reversesId_fkey"
    FOREIGN KEY ("reversesId") REFERENCES "ledger_transactions"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- A transaction cannot reverse itself.
ALTER TABLE "ledger_transactions"
    ADD CONSTRAINT "ledger_transactions_not_self_reversing"
    CHECK ("reversesId" IS NULL OR "reversesId" <> "id");

CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL,
    "transactionId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ledger_entries_accountId_createdAt_idx" ON "ledger_entries"("accountId", "createdAt");
CREATE INDEX "ledger_entries_transactionId_idx" ON "ledger_entries"("transactionId");

ALTER TABLE "ledger_entries"
    ADD CONSTRAINT "ledger_entries_transactionId_fkey"
    FOREIGN KEY ("transactionId") REFERENCES "ledger_transactions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ledger_entries"
    ADD CONSTRAINT "ledger_entries_accountId_fkey"
    FOREIGN KEY ("accountId") REFERENCES "ledger_accounts"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Direction carries the sign, so an amount is never negative. Without this a
-- "negative credit" could be written that reads as a debit to one query and a
-- credit to another.
ALTER TABLE "ledger_entries"
    ADD CONSTRAINT "ledger_entries_amount_positive"
    CHECK ("amountMinor" > 0);

-- ---------------------------------------------------------------------------
-- Immutability
--
-- Enforced here rather than only in the posting service, because a service
-- guard is bypassed by any future prisma.ledgerEntry.update, by a migration,
-- or by one psql session. Corrections go through a reversing transaction.
--
-- ledger_transactions.reversesId is set on the *reversing* row at insert time,
-- so recording a reversal needs no update and nothing legitimate is blocked.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION ledger_refuse_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION
        'ledger rows are immutable: % on % is not allowed, post a reversing transaction instead',
        TG_OP, TG_TABLE_NAME
        USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ledger_transactions_immutable"
    BEFORE UPDATE OR DELETE ON "ledger_transactions"
    FOR EACH ROW EXECUTE FUNCTION ledger_refuse_mutation();

CREATE TRIGGER "ledger_entries_immutable"
    BEFORE UPDATE OR DELETE ON "ledger_entries"
    FOR EACH ROW EXECUTE FUNCTION ledger_refuse_mutation();

-- ---------------------------------------------------------------------------
-- Balance
--
-- Checked at the end of the posting transaction, not per row, because a
-- transaction is only balanced once all of its entries exist. A deferred
-- constraint trigger is the only place this can be asserted without the
-- intermediate states of a multi-row insert tripping it.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION ledger_assert_balanced() RETURNS TRIGGER AS $$
DECLARE
    debits  BIGINT;
    credits BIGINT;
    sides   INT;
BEGIN
    SELECT
        COALESCE(SUM("amountMinor") FILTER (WHERE "direction" = 'DEBIT'), 0),
        COALESCE(SUM("amountMinor") FILTER (WHERE "direction" = 'CREDIT'), 0),
        COUNT(*)
    INTO debits, credits, sides
    FROM "ledger_entries"
    WHERE "transactionId" = NEW."transactionId";

    IF sides < 2 THEN
        RAISE EXCEPTION
            'ledger transaction % has % entries: a double entry needs at least two',
            NEW."transactionId", sides
            USING ERRCODE = 'check_violation';
    END IF;

    IF debits <> credits THEN
        RAISE EXCEPTION
            'ledger transaction % does not balance: % debited against % credited',
            NEW."transactionId", debits, credits
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "ledger_entries_balanced"
    AFTER INSERT ON "ledger_entries"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION ledger_assert_balanced();

-- Every entry of a transaction must be in the transaction's currency, and must
-- hit an account held in that currency. Mixing currencies inside one balanced
-- transaction would make the sums meaningless.
CREATE OR REPLACE FUNCTION ledger_assert_currency() RETURNS TRIGGER AS $$
DECLARE
    account_currency     VARCHAR(3);
    transaction_currency VARCHAR(3);
BEGIN
    SELECT "currency" INTO account_currency
    FROM "ledger_accounts" WHERE "id" = NEW."accountId";

    SELECT "currency" INTO transaction_currency
    FROM "ledger_transactions" WHERE "id" = NEW."transactionId";

    IF account_currency <> transaction_currency THEN
        RAISE EXCEPTION
            'ledger entry posts % account into a % transaction',
            account_currency, transaction_currency
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ledger_entries_currency"
    BEFORE INSERT ON "ledger_entries"
    FOR EACH ROW EXECUTE FUNCTION ledger_assert_currency();
