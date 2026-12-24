-- Fixes an ambiguous column in the invoice over-allocation guard.
--
-- The sum joined seller_payment_allocations to seller_payments to skip
-- rejected claims, and both tables have an "amountMinor", so PostgreSQL
-- refused the statement with 42702 rather than checking anything. The guard
-- was therefore not a guard: every allocation failed, which at least fails
-- safe, but no invoice was actually being checked.
--
-- Qualified with the alias. Caught by seller-settlement.integration.spec.ts,
-- which is the reason these guards are tested against a real database and not
-- only described in a migration.

CREATE OR REPLACE FUNCTION seller_payment_allocation_within_invoice() RETURNS TRIGGER AS $$
DECLARE
    invoice_id UUID;
    allocated BIGINT;
    own_charge BIGINT;
    invoice_ref VARCHAR(40);
BEGIN
    invoice_id := COALESCE(NEW."invoiceId", OLD."invoiceId");

    SELECT COALESCE(SUM(a."amountMinor"), 0) INTO allocated
      FROM "seller_payment_allocations" a
      JOIN "seller_payments" p ON p."id" = a."paymentId"
     WHERE a."invoiceId" = invoice_id
       AND p."status" <> 'REJECTED';

    SELECT i."subtotalMinor", i."number" INTO own_charge, invoice_ref
      FROM "seller_invoices" i WHERE i."id" = invoice_id;

    IF own_charge IS NOT NULL AND allocated > GREATEST(own_charge, 0) THEN
        RAISE EXCEPTION
            'invoice % is owed % for its own period but % has been allocated to it',
            invoice_ref, GREATEST(own_charge, 0), allocated
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
