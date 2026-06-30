-- B2B / VAT / invoice columns on stripe_orders (Checkout & Payments spec §8).
--
-- Why: the adaptive B2B checkout (spec §1–§4) + the quote→invoice lifecycle
-- (§6/§7) capture data the current schema has nowhere to put — business flag,
-- company + VAT number (and whether VIES validated it), the VAT breakdown,
-- a separate billing/invoice address, the payment-terms timestamp, and the
-- invoice's number / due date / paid date / PDF URL.
--
-- Per the locked scope boundary (skills/invoiceprocessing_adnreceipt.md), this
-- is the CHECKOUT only — NOT an accounting system. So we extend `stripe_orders`
-- with columns rather than introducing customers / invoices / payments tables.
-- The owner's external accounting tool remains the system of record for books.
--
-- Until now this data was persisted interim as `vat_meta` / `checkout_meta`
-- pseudo-lines inside `items` (see src/app/api/checkout/route.ts). These columns
-- are the durable home; promoting the pseudo-lines into them is a follow-up once
-- this migration is applied (deploy ordering: apply THIS before code writes the
-- columns, exactly as migration 0004 required).
--
-- Every column is nullable (or defaulted), so this is additive and backward-
-- compatible — existing rows and the current code keep working untouched.

alter table stripe_orders
  -- B2B / customer (spec §8 customers — flattened onto the order, no new table)
  add column if not exists is_business boolean not null default false,
  add column if not exists company_name text,
  add column if not exists vat_number text,
  add column if not exists vat_validated boolean,
  -- VAT breakdown (spec §2) — server-computed, ex-VAT prices + this on top
  add column if not exists vat_rate_bp integer,
  add column if not exists vat_amount_cents integer,
  -- Addresses (spec §3) — optional separate billing/invoice address
  add column if not exists billing_address jsonb,
  -- Order (spec §8 orders)
  add column if not exists payment_method text,
  add column if not exists financial_status text,
  add column if not exists terms_accepted_at timestamptz,
  -- Invoice (spec §8 invoices — flattened onto the order)
  add column if not exists invoice_number text,
  add column if not exists due_at timestamptz,
  add column if not exists paid_at timestamptz,
  add column if not exists invoice_pdf_url text;
