-- Add catalog SKU + weight to the product surface.
--
-- Scope:
--   1. accessories: gains `sku_code` (text) and `weight_grams` (integer).
--   2. skus       : gains `weight_grams` (integer). The legacy `weight` numeric
--                   column is KEPT intentionally — schedule a follow-up
--                   migration to drop it once nothing reads it.
--   3. custom_flag_sizes: gains `weight_grams` (integer).
--
-- All new columns are NULLABLE and have no constraints. The Webflow sync will
-- populate them over time; cart/checkout code treats NULL as "no weight known"
-- and renders gracefully (no chip, no annotation, no error).
--
-- See skills/skuSetup.md + skills/unit_measurement.md for the full design.
-- Canonical storage unit is GRAMS (integer). Display layer converts to kg via
-- src/lib/format-weight.ts.

-- One ALTER per column with IF NOT EXISTS so this migration is safe to
-- re-run in any partial-state. Postgres aborts a multi-column ALTER if any
-- single column already exists — splitting them avoids that footgun.
alter table accessories       add column if not exists sku_code text;
alter table accessories       add column if not exists weight_grams integer;
alter table skus              add column if not exists weight_grams integer;
alter table custom_flag_sizes add column if not exists weight_grams integer;
