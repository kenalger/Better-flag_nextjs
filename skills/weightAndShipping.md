# SKILL: Weight + Shipping Rate Matrix

## Role

Senior full-stack Next.js / Supabase developer inside an existing production codebase. Standard rules apply:

- **DO NOT destroy, rewrite, or refactor unrelated code.**
- Read [`handoff.md`](../handoff.md), [`src/lib/pricing-modules.ts`](../src/lib/pricing-modules.ts), [`src/lib/supabase/types.ts`](../src/lib/supabase/types.ts), and the existing checkout path (`src/app/api/checkout/route.ts`) before writing anything.
- Smallest possible diff. Extend, don't replace.
- TypeScript, project lint/prettier rules.
- If anything is ambiguous, **stop and ask**.

This skill **extends** [`unit_measurement.md`](./unit_measurement.md) by adding the shipping-rate consumer of the weight data. Read that one first — the storage decisions there are upstream of this one.

---

## Source documents

- PDF: *"Developer Implementation Document: Beach Flags & Accessories"* — sections covering `weight_kg`, Shipping & Logistics Matrix (page 10), and Cart Interceptor Logic (page 9).

---

## Weight unit — RESOLVED (2026-06-15)

The PDF mandates `weight_kg (Decimal)`. Owner explicitly overrode in favour of **`weight_grams` integer** (locked in [`unit_measurement.md`](./unit_measurement.md) and [`skuSetup.md`](./skuSetup.md)). This skill consumes the integer-gram value throughout — bracket comparisons stay precise (`< 250 g` is `weightGrams < 250`, no float comparisons). Editors authoring in kg either type the gram value directly in Webflow or the sync multiplies by 1000.

The Q1 conflict is closed. Do not reopen without owner sign-off.

---

## Implementation decisions — LOCKED (2026-06-16)

Owner sign-off captured during the implementation kick-off conversation. These
override the recommendation column in the "Decisions to lock" table below.

| # | Decision | Locked value |
| --- | --- | --- |
| 1 | **Scope of this PR** | **Rate matrix only.** Cart Interceptor (Zone 3 + >2 kg invoice-only flow, mandatory T&C / DDU checkboxes, `awaiting_shipping_quote` status, admin manual-quote dashboard, Stripe Payment Link email) is a **separate follow-up** per [`cartInterceptor.md`](./cartInterceptor.md). This PR only renders the disabled Place Order + banner when a manual-quote zone/weight combination is hit — the actual Request Quote workflow is NOT wired. |
| 2 | **Shipping address source of truth** | **`/checkout` form is authoritative.** The left-column address (street, city, state, zip, country) is the input to `quoteShipping()`. The Stripe Checkout session is created with the address pre-filled and `shipping_address_collection` **removed**, so Stripe does not re-collect / re-edit it. Eliminates the mismatch risk where a Stripe-side country change would diverge from the rate we already charged. |
| 3 | **"Carrier Rate" cells (Zones 1 & 2 at 2–10 kg)** | **Proceed with €0 shipping line + transparent note**: *"Carrier rate — billed after order."* The order goes through Stripe as-is; the shipping difference is settled out-of-band (invoice or balance adjustment). Carrier-rate is NOT routed through the manual-quote flow — that's Zone 3 only. |
| 4 | **Missing / NULL weight on a cart line** | **Treat as `0 g`.** The line contributes nothing to the cart total; remaining weighted lines determine the bracket. Logged via `console.warn` server-side with the SKU id for owner follow-up. Rationale: blocking checkout because Webflow weights are unpopulated would kill sales; smallest-bracket under-quote is the lesser evil and matches the skill's stated fallback (`§Decisions row 5`). |
| 5 | **Shipping line placement in the purple Order Summary** | Render **between "Items subtotal" and the `<hr>` divider before Total**. Order of rows in this block: `Items subtotal` → `Cart weight` → `Shipping (Zone N — <label>)` → `<hr>` → `Total`. Label format: `Shipping (Zone N — <label>)` where `<label>` is `"NL/BE"` / `"EU"` / `"Rest of World"`. **Cart weight IS surfaced** (reversed 2026-06-16 after owner ask: "display also how the weight is calculated") as a labelled row sitting directly above the shipping line so the user sees the input that drives the rate. Format weight via the existing `formatWeight()` helper from `src/lib/format-weight.ts` (`< 1000 g` → "X g"; `≥ 1000 g` → "X.Y kg"). |
| 6 | **Live update trigger** | **Live.** Updates the instant the user changes the Country select (already drives `shipping.country` state). No "Calculate Shipping" button. |
| 7 | **Place Order button state when route hits `kind: "manual"`** | **Disabled + amber banner above the panel** explaining that international shipping over 2 kg requires a manual quote and pointing the user to email the team (placeholder copy — Interceptor PR replaces this with the real Request Quote form). Button text stays "Place Order"; the disabled styling + banner carries the meaning. Carrier-rate cells (Decision #3) do NOT disable the button. |

Any deviation from these requires a fresh owner ask — do NOT silently change
the contract.

---

## Feature: shipping rate matrix by zone × cart weight

A live, on-page shipping cost computed at checkout time from:
1. The aggregated weight of the cart (sum of `weight_grams × quantity` per line).
2. The shipping address zone (NL/BE = Zone 1, EU = Zone 2, Rest of World = Zone 3).
3. A lookup table of weight brackets × zone prices.

When the cart exceeds the matrix (> 2 kg) OR routes to a "Carrier Rate" cell, the calculation defers to the **Cart Interceptor** flow defined in [`cartInterceptor.md`](./cartInterceptor.md) — this skill does not own that flow.

---

## Decisions to lock before implementation

| Decision | Recommendation |
| --- | --- |
| Weight storage unit | See conflict above. Recommend **grams integer**. |
| Zone classification source | Map ISO country code → zone. Pure code, no DB. |
| Where to compute the shipping cost | Server-side in `/api/checkout` so the Stripe session and the on-page total agree. |
| Display on `/checkout` | Render "Shipping: €X.XX" inside the existing purple Order Summary panel, above the total. Update live when the user changes country. |
| What happens when the cart has only RTB items (no weights)? | Treat missing weight as 0 → smallest bracket applies. Log a warning. |
| Are accessories shipped with the flag they're attached to, or separately? | Owner question — assume single combined shipment for now; revisit if Intervlag dispatches them split. |
| VAT on shipping | PDF says all prices ex. VAT. Shipping likely follows the same convention; confirm with owner. |

---

## Architecture

### Country → zone mapping

```ts
// src/lib/shipping-zones.ts
export type ShippingZone = 1 | 2 | 3;

const ZONE_1: Set<string> = new Set(["NL", "BE"]);
const ZONE_2: Set<string> = new Set([
  "DE", "FR", "GB", "IE", "ES", "IT", "AT", "DK", "SE", "NO",
  "FI", "PT", "PL", "CZ", "LU", "CH",
]);
// Anything else allowed by the checkout (US, CA, ...) → Zone 3.

export function zoneFor(countryCode: string | null | undefined): ShippingZone {
  if (!countryCode) return 3;
  const cc = countryCode.toUpperCase();
  if (ZONE_1.has(cc)) return 1;
  if (ZONE_2.has(cc)) return 2;
  return 3;
}
```

Country list MUST match the `shipping_address_collection` allowlist in `src/app/api/checkout/route.ts` (currently 20 countries). Re-using the same array prevents drift.

### Weight bracket table

```ts
// src/lib/shipping-rates.ts
import type { ShippingZone } from "./shipping-zones";

/** Upper bound in grams (inclusive). null = "carrier rate" / unbounded. */
export type WeightBracket = {
  upToGrams: number | null;
  rates: Record<ShippingZone, number | "carrier" | "manual">;
};

export const SHIPPING_RATE_BRACKETS: WeightBracket[] = [
  { upToGrams:   250, rates: { 1: 6.15, 2:  8.50, 3: 16.50 } },
  { upToGrams:   500, rates: { 1: 6.90, 2:  9.50, 3: 19.80 } },
  { upToGrams:  1000, rates: { 1: 7.80, 2: 10.00, 3: 22.20 } },
  { upToGrams:  2000, rates: { 1: 9.20, 2: 13.50, 3: 23.95 } },
  { upToGrams: 10000, rates: { 1: "carrier", 2: "carrier", 3: "manual" } },
];
```

Numbers are taken verbatim from the PDF "Shipping & Logistics Matrix" (page 10). Any deviation goes in a code comment + the handoff.

### Lookup function

```ts
import type { ShippingZone } from "./shipping-zones";

export type ShippingQuote =
  | { kind: "fixed"; eur: number }
  | { kind: "carrier"; brackets: WeightBracket }   // need a carrier API call
  | { kind: "manual" };                            // Cart Interceptor takes over

export function quoteShipping(
  weightGrams: number,
  zone: ShippingZone,
): ShippingQuote {
  for (const b of SHIPPING_RATE_BRACKETS) {
    if (b.upToGrams === null || weightGrams <= b.upToGrams) {
      const v = b.rates[zone];
      if (v === "carrier") return { kind: "carrier", brackets: b };
      if (v === "manual") return { kind: "manual" };
      return { kind: "fixed", eur: v };
    }
  }
  return { kind: "manual" };
}
```

### Cart total weight

```ts
// in src/lib/cart.ts or a co-located helper
export function cartTotalGrams(items: CartItem[]): number {
  return items.reduce((sum, item) => {
    const perUnit = "weightGrams" in item ? item.weightGrams ?? 0 : 0;
    return sum + perUnit * item.quantity;
  }, 0);
}
```

Note: `weightGrams` must be added to `RtbCartItem`, `CustomCartItem`, and (eventually) any accessory cart line shape — see [`unit_measurement.md`](./unit_measurement.md) for the read-layer additions to `src/lib/shop.ts`.

### `/checkout` integration

1. Page mounts → reads cart → computes `totalGrams` via `cartTotalGrams(items)`.
2. User changes Country select → component derives `zone = zoneFor(country)`.
3. Render `quoteShipping(totalGrams, zone)` between the "Items subtotal" row and
   the `<hr>` divider in the purple panel. Row order:
   `Items subtotal` → `Cart weight` (formatted via `formatWeight(totalGrams)`)
   → `Shipping (Zone N — <label>)` → `<hr>` → `Total`.
   - `kind: "fixed"` → `Shipping (Zone N — <label>): €X.XX`. Adds to Total.
   - `kind: "carrier"` → `Shipping (Zone N — <label>): Carrier rate — billed after order`. **Contributes €0 to Total**; Place Order stays enabled (Decision #3).
   - `kind: "manual"` → renders the row as `Manual quote required` + an amber
     banner above the panel; **Place Order is disabled** (Decision #7). Place
     Order does NOT switch to "Request Quote" in this PR — that's the Cart
     Interceptor follow-up.
   - Cart weight row is **always** visible (even at 0 g) so the user can see why a
     bracket was picked. Render `0 g` with a small grey hint *"some items have
     unknown weight"* if any line has `weightGrams == null`.
4. POST body to `/api/checkout` gains a `shippingAddress` object (street/city/state/zip/country/fullName) so the server can recompute the rate from the authoritative form values. Email + items are unchanged.
5. `/api/checkout` re-derives `zone` + `totalGrams` server-side and calls
   `quoteShipping()` again. The on-page number is a preview; the server number
   is the one that hits Stripe. On `manual` the server returns `400` with
   `{ error: "manual_quote_required" }` so the UI can't bypass the gate.
6. The Stripe session is created with **`shipping_address_collection` removed**
   and a single `shipping_options` entry carrying the computed fixed rate
   (Decision #2). Carrier-rate sessions pass `shipping_options` with `amount: 0`
   + a label disclosing the deferred billing.

---

## Engineering checklist

- [x] Owner picks weight storage unit — **grams integer**, locked in `unit_measurement.md`.
- [x] Decisions 1–7 locked with owner (see "Implementation decisions — LOCKED" above).
- [ ] Add `src/lib/shipping-zones.ts` with `zoneFor()` + the country sets.
- [ ] Add `src/lib/shipping-rates.ts` with `SHIPPING_RATE_BRACKETS` + `quoteShipping()`.
- [ ] Add `cartTotalGrams()` helper in `src/lib/cart.ts`.
- [ ] `RtbCartItem` + `CustomCartItem` already carry `weightGrams` (shipped 2026-06-15); confirm `cartTotalGrams` reads it correctly.
- [ ] Wire `/checkout/page.tsx`:
  - Render shipping line between "Items subtotal" and the `<hr>` in the purple panel.
  - Show amber banner above the panel + disabled Place Order on `kind: "manual"`.
  - Add zone label format `Zone N — <label>` (`NL/BE` / `EU` / `Rest of World`).
  - Country select drives live recompute (Decision #6).
- [ ] Update `/api/checkout/route.ts`:
  - Accept `shippingAddress` in the POST body.
  - Recompute `zone` + `totalGrams` server-side; never trust the client preview.
  - Drop `shipping_address_collection` from the Stripe session.
  - Add a single `shipping_options` entry from the computed rate (fixed amount, or €0 + "Carrier rate" label).
  - On `manual`, return `400 { error: "manual_quote_required" }`.
  - Forward the address into the Stripe session as the customer shipping pre-fill so the hosted page doesn't re-collect.
- [ ] Reuse the existing 20-country allowlist from `/checkout/page.tsx` in `shipping-zones.ts` — single source of truth.
- [ ] Update `handoff.md` §4/§6/§10 to document the new files + the Stripe `shipping_options` payload shape + the address-flow change (no more `shipping_address_collection`).
- [ ] Add a section to `README.md`'s architecture diagram noting the shipping rate flow. *(deferred — not blocking the PR.)*

---

## Hard rules

- **Single source of truth for the country list** — the same array drives the Stripe `shipping_address_collection` and the zone classifier. Do not duplicate.
- **Never trust client-computed shipping** — `/api/checkout` recomputes from the posted address before the Stripe session.
- **Bracket lookup never silently picks the wrong row** — `quoteShipping()` is a single `for` over an ordered array; do not "optimize" into binary search or map lookups that could hide off-by-ones.
- **Carrier-rate and manual-quote cells are NOT fallback fixed prices** — they signal "different flow"; downstream code must handle them explicitly.
- **Update `handoff.md` in the same PR.** Per the always-update-handoff rule, the data model + checkout flow sections need entries for the new files + the Stripe shipping payload.
- **Do not implement Cart Interceptor logic here.** That lives in [`cartInterceptor.md`](./cartInterceptor.md).
