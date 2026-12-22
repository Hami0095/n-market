-- Add checkout / delivery / totals fields to orders table
ALTER TABLE orders
  ADD COLUMN reference              VARCHAR(20)    UNIQUE,
  ADD COLUMN payment_method         TEXT           NOT NULL DEFAULT 'COD',
  ADD COLUMN subtotal               DECIMAL(12,2)  NOT NULL DEFAULT 0,
  ADD COLUMN delivery_fee           DECIMAL(12,2)  NOT NULL DEFAULT 0,
  ADD COLUMN platform_fee           DECIMAL(12,2)  NOT NULL DEFAULT 0,
  ADD COLUMN discount               DECIMAL(12,2)  NOT NULL DEFAULT 0,
  ADD COLUMN full_name              TEXT,
  ADD COLUMN phone                  TEXT,
  ADD COLUMN email                  TEXT,
  ADD COLUMN address_line1          TEXT,
  ADD COLUMN address_line2          TEXT,
  ADD COLUMN city                   TEXT,
  ADD COLUMN province               TEXT,
  ADD COLUMN postal_code            TEXT,
  ADD COLUMN delivery_instructions  TEXT,
  ADD COLUMN cancelled_reason       TEXT,
  ADD COLUMN cancelled_at           TIMESTAMPTZ(3);
