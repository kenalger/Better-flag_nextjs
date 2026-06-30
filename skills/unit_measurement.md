# SKILL: Per-Product Weight Measurement

## Role

You are acting as a **senior full-stack Next.js / Supabase developer** inside an existing production codebase. Standard rules apply:

- **DO NOT destroy, rewrite, or refactor unrelated code.** No drive-by cleanups.
- Read the existing schema (`src/lib/supabase/types.ts`), the Webflow sync script (`scripts/sync-webflow.ts`), and the order paths (`src/app/api/checkout/route.ts`, `src/app/api/stripe/webhook/route.ts`) before writing anything.
- Smallest possible diff. Extend, don't replace.
- TypeScript, project lint/prettier rules.
- If anything is ambiguous, **stop and ask** — do not guess units or scope.

---

## Feature: per-item weight that drives shipping calculations and customer-facing display

Today the schema has a `weight: number | null` column on `skus` only. It is populated by the Webflow sync (`scripts/sync-webflow.ts:267`) but **never read** anywhere downstream. `accessories` and `custom_flags` have no weight at all. There is no unit metadata anywhere in the schema, and dimensions on `skus` (`width/length/height`) are also unitless.

This skill adds weight as a **first-class, dynamically-displayed measurement** across the product surface, with one canonical storage unit and a flexible render helper.

---

## Decisions locked (from owner conversation, 2026-06-15)

| Decision         | Choice                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------ |
| **Purpose**      | (1) shipping rate calculation, (2) customer-facing display on product pages / cart lines.   |
| **Storage unit** | **Grams, integer.** Column name encodes the unit: `weight_grams`. No companion unit column. |
| **Display**      | **Dynamic.** `< 1000 g → "X g"`, `≥ 1000 g → "X.Y kg"`. Helper utility lives once.          |
| **Scope**        | `skus` (RTB variants), `accessories`, `custom_flag_sizes`.                                  |
| **Source of truth for Beach Flag weights** | Owner-supplied: Feather S = 200 g, M = 300 g, L = 400 g (matches Interflag NL dimensions 60×220 / 70×315 / 80×430 cm already in `pricing-modules.ts`). |

### Open questions to confirm BEFORE migrating

1. **Does weight vary per model within the same size?** (e.g. Square S vs Feather S — both "Small" but different shapes.) Owner currently thinks "per size, not model", but the supplier data only shows Feather. If Square materially differs, weight needs to live on a `(model_id, size_id)` join, not on `custom_flag_sizes` alone. Default if undecided: put it on `custom_flag_sizes` and revisit when Square data lands.
2. **Beach Flag override path.** `src/lib/pricing-modules.ts` already encodes a shape×size matrix for Beach Flags (China, Interflag NL, Hemptex NL). The owner-provided weights match the Interflag NL rows exactly. Option A: also encode `weightGrams` in `pricing-modules.ts` and read from there for Beach Flags; Option B: put weight on `custom_flag_sizes` and let DB win. **Pick one, document why.** A keeps Beach Flags fully code-driven (no sync round-trip); B makes the schema the single source. Don't ship both.
3. **Accessory weights** — values are not yet supplied. Migration ships the column nullable; populate via Webflow sync once owner provides the numbers.
4. **Intervlag XML weight field** — the current `buildIntervlagXml` doesn't carry weight. Confirm whether their spec accepts one; if not, scope this feature to shipping/display only.

---

## Architecture

### Storage

```sql
-- One column per table that needs weight. Integer, grams, nullable.
ALTER TABLE skus              ADD COLUMN weight_grams integer;
ALTER TABLE accessories       ADD COLUMN weight_grams integer;
ALTER TABLE custom_flag_sizes ADD COLUMN weight_grams integer;
```

- Existing `skus.weight` (numeric, unitless) is **kept** as legacy — do not drop in the same migration. After populating `weight_grams` end-to-end and confirming nothing reads `skus.weight`, schedule a follow-up cleanup migration.
- No `weight_unit` enum. Unit is part of the column name forever.

### Sync (`scripts/sync-webflow.ts`)

Add a Webflow field map for each affected collection:

- `skus.weight_grams` ← Webflow SKU field `weight-grams` (or whatever the editor picks — name it consistently in Webflow).
- `accessories.weight_grams` ← Webflow accessory field `weight-grams`.
- `custom_flag_sizes.weight_grams` ← Webflow custom-flag-sizes field `weight-grams`.

If editors author in kg in Webflow, multiply by 1000 in the sync — but **store an integer of grams in Postgres**. Document the convention in the sync script comment.

### Read layer (`src/lib/shop.ts`)

Surface `weightGrams: number | null` on:

- `ProductSku`
- `CustomFlagAccessory`
- `CustomFlagSize`

Do NOT add a unit field on the TS types — the unit is grams by contract.

### Display helper

Create a small utility — `src/lib/format-weight.ts`:

```ts
export function formatWeight(grams: number | null | undefined): string {
  if (grams == null) return "";
  if (grams < 1000) return `${grams} g`;
  return `${(grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1)} kg`;
}
```

Examples: `200 → "200 g"`, `1000 → "1 kg"`, `1250 → "1.3 kg"`.

Use it everywhere weight is rendered. Never inline the `< 1000` check.

### Downstream consumers

| Surface                          | Change                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| Product detail (RTB)             | Render `formatWeight(sku.weightGrams)` near dimensions if non-null.                   |
| Custom-flag configurator         | Show `formatWeight(size.weightGrams)` on the size card after selection.               |
| Cart line (`CartLineItems.tsx`)  | Optional: tiny "≈ 1.2 kg" annotation under the line. Skip if it crowds the layout.    |
| `/api/checkout`                  | Include `weight_grams` in Stripe `product_data.metadata` per line. Sum to `metadata.total_weight_grams` on the session for shipping integrations.  |
| Stripe webhook                   | Persist totals (already snapshotted via `stripe_orders.items` JSON — no change needed). |
| Intervlag XML (`buildIntervlagXml`) | Add weight only if Intervlag's spec carries a field for it (see open question 4).  |

### Beach Flag special case

If decision goes to **Option A** in open question 2:

- Add `weightGrams: number` to each `BeachFlagSize` row in `src/lib/pricing-modules.ts` (Interflag NL: 200/300/400 g for Feather S/M/L; China and Hemptex NL: confirm with owner — likely the same).
- The configurator reads weight from the active pricing module via `resolveModule(material, deliveryId)` after a size is chosen.
- `custom_flag_sizes.weight_grams` stays NULL for Beach Flag sizes and is treated as a fallback for non-beach custom flags.

If decision goes to **Option B**:

- Populate `custom_flag_sizes.weight_grams` for Beach Flag sizes via Webflow sync.
- `pricing-modules.ts` carries no weight data.

---

## Engineering checklist

- [ ] Confirm open questions 1–4 with owner before writing any migration.
- [ ] Migration: add `weight_grams integer` to `skus`, `accessories`, `custom_flag_sizes`.
- [ ] Regenerate types: `npm run supabase:types`.
- [ ] Update `scripts/sync-webflow.ts` to map the new Webflow fields. Document the kg↔g convention in a comment.
- [ ] Surface `weightGrams` on `ProductSku`, `CustomFlagAccessory`, `CustomFlagSize` in `src/lib/shop.ts`.
- [ ] Add `src/lib/format-weight.ts` with `formatWeight()`.
- [ ] Render weight where appropriate (product detail, configurator size cards). Use `formatWeight()` only.
- [ ] Pipe `weight_grams` per line into Stripe `product_data.metadata` and `metadata.total_weight_grams` on the session.
- [ ] If Intervlag spec accepts weight, add to `buildIntervlagXml`.
- [ ] Do **not** drop `skus.weight` in this PR — leave the legacy column. Schedule a follow-up cleanup migration once the new path is live and nothing reads the old column.
- [ ] Update `handoff.md` §4 (data model) and §10 (known gaps): note the new columns + any deferred work (e.g. Beach Flag weight source, Intervlag weight field).
- [ ] Update `README.md` ER section if the schema view shifts materially.

---

## Hard rules

- **Single canonical storage unit (grams).** No per-row unit enum.
- **All display goes through `formatWeight()`.** No ad-hoc `< 1000` checks scattered in JSX.
- **Beach Flag weight source** is whichever side won open question 2 — do not duplicate the data in both `pricing-modules.ts` and `custom_flag_sizes`.
- **Do not delete `skus.weight`** in the same PR that adds `weight_grams`. Migration cleanup is a separate, intentional step.
- **Do not stub fake weights** for accessories or for missing models. Null until owner provides values.
- **Update `handoff.md` in the same PR** that ships any of this work. Stale handoff docs cause regressions — see the configurator-step-locking memory.
