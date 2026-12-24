-- Fixes the wording of the invoice-line guard.
--
-- plpgsql's RAISE takes `%` and nothing else, so `%d` printed the operation
-- and then a stray "d": "the lines of an issued invoice cannot be INSERTd".
-- A seller-facing system should not emit that, and neither should a log.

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
            'the lines of an issued invoice are fixed, so % is not allowed: void it and issue another',
            TG_OP
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;
