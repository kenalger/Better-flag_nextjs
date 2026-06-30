-- Idempotency guard for custom-order fulfilment.
--
-- Why: enabling delayed-notification payment methods (iDEAL/Bancontact/SEPA/
-- Klarna) means order fulfilment can now be triggered by TWO Stripe events
-- (`checkout.session.completed` for sync methods, `async_payment_succeeded`
-- for delayed ones) AND Stripe retries webhook delivery. Without a DB-level
-- guard, a duplicate trigger could insert a second `intervlag_orders` row for
-- the same line → a duplicate production dispatch.
--
-- `intervlag_orders.reference` already carries a per-line-unique value of the
-- shape `<stripe-order-ref>-<line-index>` (e.g. BF-LZ12-AB3CDE-1). Making it
-- UNIQUE lets the webhook upsert with `onConflict: reference, ignoreDuplicates`
-- so a re-delivery is a no-op instead of a duplicate row. Belt-and-suspenders
-- with the status compare-and-set guard in the webhook's fulfilOrder().
--
-- See skills/stripe_integration.md §4.3 and Known Gaps §10.5.
--
-- NOTE: if any duplicate `reference` values already exist this will fail to
-- create the index — de-duplicate first. None are expected (the suffix shape
-- has always been unique per delivery).

create unique index if not exists intervlag_orders_reference_key
  on intervlag_orders (reference);
