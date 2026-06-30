# SKILL: SKU Convention + Surfacing Across the Sales Surface

## Role

Senior full-stack Next.js / Supabase developer inside an existing production codebase. Standard rules apply:

- **DO NOT destroy, rewrite, or refactor unrelated code.** No drive-by cleanups.
- Read [`handoff.md`](../handoff.md), [`src/lib/pricing-modules.ts`](../src/lib/pricing-modules.ts), [`src/lib/intervlag-skus.ts`](../src/lib/intervlag-skus.ts), [`src/lib/supabase/types.ts`](../src/lib/supabase/types.ts), [`scripts/sync-webflow.ts`](../scripts/sync-webflow.ts), the cart shapes in [`src/lib/cart.ts`](../src/lib/cart.ts), and the order routes (`src/app/api/checkout/route.ts`, `src/app/api/stripe/webhook/route.ts`) before writing anything.
- Smallest possible diff. Extend, don't replace.
- TypeScript, project lint/prettier rules.
- If anything is ambiguous, **stop and ask**.

---

## Source documents

- PDF: *"Developer Implementation Document: Beach Flags & Accessories"* — Module 1 (page 1–2), Module 2 (page 3–4), Module 3 (page 5–6), Module 4 (page 7) — each row has a `SKU` column.

---

## Background — there are already two SKU systems in this codebase

Don't conflate them.

| System | Format | Lives in | Purpose |
| --- | --- | --- | --- |
| **Catalog SKU** (this skill) | `BEACH-EXP-FE-S` for flags, `ACC-PLATE-15` for accessories | Source PDF; `MODULE_4_ACCESSORIES` registry in `pricing-modules.ts` already encodes the accessory side. RTB has a `skus.sku_code` column populated by Webflow sync. | Customer-visible product identification: cart lines, receipts, ops cross-reference. |
| **Intervlag fulfillment SKU** | `PRODUCT-MATERIAL-SIZE-QUANTITY-TURNAROUND-[FINISHING]`, e.g. `BF-230-S-25-3-[FRAME]` | `src/lib/intervlag-skus.ts` (mappings still `TODO(intervlag): confirm`). Computed at webhook dispatch time. | Print partner's order spec — encodes routing + finishing, used in the XML payload. |

This skill is about the **Catalog SKU**. It does not change the Intervlag fulfillment format. The two systems coexist forever; we just need a clean translation function at the boundary.

---

## Feature: a single, formal SKU convention for everything Better Flags sells

Every product the customer can put in the cart gets a catalog SKU:

- **Beach Flags** (custom flag, model × size): one of 6 deterministic codes from `BEACH-EXP-{FE|SQ}-{S|M|L}`.
- **Standalone accessories**: 11 fixed codes from `ACC-{TYPE}-{VARIANT}`.
- **RTB products**: whatever Webflow's `sku` field provides on the SKU row — already stored in `skus.sku_code`. No format constraint imposed by this skill; RTB SKUs are whatever the editor types.

The SKU surfaces in:

- Cart drawer line + `/checkout` summary panel (under the variant label).
- Stripe Checkout `product_data.metadata.sku`, so it appears on receipts.
- `stripe_orders.items` JSON snapshot.
- `intervlag_orders` selections JSON (for cross-reference; Intervlag's own SKU stays in `xml_content`).
- Admin views (Supabase Studio, future `/admin/orders`).

---

## Decisions locked (2026-06-15)

| # | Question | Decision |
| --- | --- | --- |
| **Q1** | Weight unit | **`weight_grams` integer.** Carried over from [`unit_measurement.md`](./unit_measurement.md); PDF's `weight_kg` mandate intentionally overridden. Editors who think in kg multiply by 1000 in Webflow (or the sync converts). |
| **Q2** | Custom-flag (Beach Flag) variant SKU storage | **Builder function from registry.** The 6 deterministic codes (`BEACH-EXP-{FE\|SQ}-{S\|M\|L}`) live as `sku` string literals next to their prices in `src/lib/pricing-modules.ts`. `buildCatalogSku({family: "beach", shape, size})` reads them at Add-to-Cart. No DB rows, no Webflow authoring, no migration. |
| **Q3** | Accessories SKU column | **Add `sku_code text` to the `accessories` table, NULLABLE, no UNIQUE constraint for v1.** Sync writes whatever Webflow's `sku` field carries. Pre-existing rows stay NULL until editors populate; cart line just omits the chip when null. Tightening to `NOT NULL UNIQUE` is a follow-up migration once backfill is complete. |
| **Q4** | Catalog SKU in Intervlag XML | **No.** Catalog SKU stays in `stripe_orders.items` and `intervlag_orders.selections` JSON for internal cross-reference only. `buildIntervlagXml` is untouched — Intervlag continues to receive only their fulfillment SKU. |
| **Timing** | Migration co-ship | **`sku_code` + `weight_grams` ship in a single migration** on the `accessories` table. `custom_flag_sizes` and `skus` get `weight_grams` only (no SKU column — RTB already has `sku_code`, custom flags don't need one). |

The "Open Questions" section that previously lived here is intentionally removed — these answers are the spec now.

---

## Decisions already implied by the PDF (no owner question needed)

| Decision | Locked |
| --- | --- |
| SKU format for Beach Flags | `BEACH-EXP-{FE|SQ}-{S|M|L}` — six fixed codes. |
| Accessory SKUs | The 11 codes in `MODULE_4_ACCESSORIES`. Source: PDF page 7. |
| RTB SKU format | Whatever Webflow editor types into the SKU field. No imposed convention. |
| Generation for Beach Flag SKUs | Deterministic from configurator state. **Editors never author Beach Flag SKUs**; they're a function output. |
| Routing prefix "EXP" | Literal. The same SKU code (`BEACH-EXP-FE-S`) appears in all three production modules (China / Interflag NL / Hemptex NL) with different physical dimensions. **The SKU does NOT encode routing.** Routing is carried as a separate column on the order line (`module` or `delivery_choice`). |

---

## Architecture

### Catalog SKU builder

```ts
// src/lib/catalog-sku.ts
import type { Shape, Size } from "./pricing-modules";

export type BeachFlagSkuInput = {
  family: "beach";
  shape: Shape;          // "feather" | "square"
  size: Size;            // "small" | "medium" | "large"
};

export function buildCatalogSku(input: BeachFlagSkuInput): string {
  if (input.family === "beach") {
    const shape = input.shape === "feather" ? "FE" : "SQ";
    const size = ({ small: "S", medium: "M", large: "L" } as const)[input.size];
    return `BEACH-EXP-${shape}-${size}`;
  }
  // Future families (e.g. mast-flags, banners) plug in here.
  throw new Error(`Unsupported SKU family: ${(input as { family: string }).family}`);
}
```

### Registry extension (Option Q2-a)

Add a `sku` field to each shape/size cell in `pricing-modules.ts` so the data sits next to the price:

```ts
// Sketch — actual structural change deferred until Q2 is answered.
type ShapeSizeCell = { sku: string; price: Record<QuantityTier, number> };
```

The builder reads the SKU literal from the registry rather than recomputing on every call. This makes the SKU a single-source-of-truth value, not a derived string, so swapping a code (e.g. supplier renames `BEACH-EXP-FE-S` to `BF-FE-S`) is a one-line edit.

### Intervlag SKU stays separate

`src/lib/intervlag-skus.ts` is untouched by this skill. The webhook continues to compute the fulfillment SKU from `(slug, material, size, qty, turnaround, finishing)` using the existing helpers. If Q4 picks (a), `buildIntervlagXml` additionally embeds the catalog SKU as an `<id_reference_label>` for cross-reference.

### Read-layer surfacing

#### Cart line shapes

```ts
// src/lib/cart.ts — add `catalogSku: string` to both line types.
type RtbCartItem = { kind: "rtb"; /* existing */ catalogSku: string; ... };
type CustomCartItem = { kind: "custom"; /* existing */ catalogSku: string; ... };
```

- **RTB:** comes from `sku.sku_code`. If null (legacy data), fall back to `sku.slug` and log a warning — the cart still works; just no SKU shown.
- **Custom (Beach Flag):** computed at Add-to-Cart via `buildCatalogSku({family: "beach", shape, size})`.
- **Accessories:** if Q3 picks (a), comes from `accessories.sku_code`; if (b), looked up in `MODULE_4_ACCESSORIES` by name.

Migration of pre-existing cart lines: bump the cart storage version key from `bf-cart-v1` to `bf-cart-v2` and reuse the existing `migrate()` pattern (handoff §5). Old lines without `catalogSku` get `null`; the cart still renders without the SKU row.

#### Cart UI

In `CartLineItems.tsx#RtbRow` and `#CustomRow`, render a small SKU chip below the variant label when present:

```tsx
{item.catalogSku && (
  <span className="bf-sku-chip" aria-label={`SKU ${item.catalogSku}`}>
    {item.catalogSku}
  </span>
)}
```

Keep the chip styling restrained (monospace, light gray, 11px) — it's a reference, not a feature.

#### Stripe metadata

In `/api/checkout/route.ts`, per line item:

```ts
product_data: {
  metadata: {
    ...existing,
    catalog_sku: item.catalogSku ?? "",
  },
}
```

#### Stripe webhook → order tables

The existing `stripe_orders.items` JSON snapshot already captures whatever shape the cart line has, so adding `catalogSku` to the line shape lands it in `items` automatically — no schema change there. For `intervlag_orders`, add the catalog SKU to the `selections` JSON the webhook writes (cheap, no migration).

---

## Engineering checklist

- [ ] Owner answers Q1–Q4 above.
- [ ] Add `src/lib/catalog-sku.ts` with `buildCatalogSku()`.
- [ ] If Q2 = (a): extend `PRICE_MODULES` cells with a `sku` literal. If Q2 = (b): migration + sync field + read-layer surface.
- [ ] If Q3 = (a): migration `ALTER TABLE accessories ADD COLUMN sku_code text`; map a Webflow field in `sync-webflow.ts`; surface on `CustomFlagAccessory` in `shop.ts`.
- [ ] Bump cart version key to `bf-cart-v2`; extend `migrate()` to leave `catalogSku` as `null` on old lines.
- [ ] Update `RtbCartItem` + `CustomCartItem` type to carry `catalogSku`.
- [ ] Wire `addRtbItem` (`ProductBuyForm.tsx`) to read `sku.sku_code` and pass it through.
- [ ] Wire `addCustomItem` (`QuoteWidget.tsx#handleAddToCart`) to call `buildCatalogSku()` at the moment the cart line is built.
- [ ] Render the SKU chip in `CartLineItems.tsx#RtbRow` + `#CustomRow`.
- [ ] Add `catalog_sku` to Stripe `product_data.metadata` in `/api/checkout`.
- [ ] If Q4 = (a): add `<id_reference_label>` to `buildIntervlagXml`; otherwise skip.
- [ ] Update `handoff.md` §4 (catalog vs Intervlag SKU distinction), §5 (cart version bump), §6 (Stripe metadata), and Known Gaps §10–§11 (mark this skill resolved).
- [ ] Update `README.md` data-model section to mention the catalog SKU convention next to the catalog tables.

---

## Edge cases to test

- Adding the same RTB SKU twice → existing merge logic by `skuId` still applies; the SKU chip just renders once per line.
- Adding two different Beach Flag custom configurations that resolve to the same catalog SKU (e.g. same model + size, different routing) → still merge to one cart line? **No** — custom lines never merge (handoff §5). Two cart lines, same SKU chip, different selections beneath. Confirm this is intentional with the owner.
- A legacy cart loaded from `bf-cart-v1` → `migrate()` returns lines without `catalogSku`; the chip is omitted; cart still works.
- An RTB SKU that has a null `sku_code` in the DB → the chip is omitted; cart still works; a single console warning is logged in dev only.
- Editor renames `BEACH-EXP-FE-S` to `BF-FE-S` → single-line change in the registry; the builder picks it up; old `stripe_orders.items` snapshots keep the old code (they're historical, not live).

---

## Hard rules

- **The catalog SKU is NOT the Intervlag SKU.** They have different formats, different purposes, different lifecycles. Do not introduce a single `sku` field that tries to be both.
- **The SKU does NOT encode routing.** "EXP" is a literal segment that appears in all three production modules. Carry routing on a separate field.
- **Beach Flag SKUs are deterministic — never author them.** Editors do not type Beach Flag SKUs; the function generates them from configurator state.
- **Registry is the single source of truth.** Whether SKU literals live in `pricing-modules.ts` (Q2-a) or in DB rows (Q2-b), there is exactly one place per family. Do not duplicate.
- **Cart version bump is opt-in for old data, not a forced migration.** Lines without `catalogSku` render and check out fine; the chip is just absent.
- **Do not delete the existing `skus.weight` column** as a side effect — that's `unit_measurement.md`'s problem, not this PR's.
- **Update `handoff.md` in the same PR** — per the always-update-handoff rule.
- **Do not implement Q1's weight migration here.** Co-ordinate with `unit_measurement.md` so a single ALTER TABLE adds both `sku_code` (if Q3-a) and `weight_grams` to `accessories` in one go. Two adjacent migrations on the same table is sloppy.
