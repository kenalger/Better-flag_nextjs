/**
 * Rectangular-flag engine — the shared abstraction behind Mast Flags and
 * Vertical Banners. Both are configured the same way ("size + production route,
 * no model step") and differ ONLY in their data tables, so the configurator
 * (page.tsx), the interaction island (Configurator.tsx) and the quote builder
 * (QuoteWidget.tsx) all drive off this single `RectConfig` instead of branching
 * per slug.
 *
 * `getRectConfig(slug)` returns null for every other flag (Beach Flags etc.),
 * which keeps those flows on their original DB-driven path untouched.
 *
 * The per-product price/SKU/weight data lives in self-contained modules:
 *   - mast-pricing.ts      (mast-flags)
 *   - vertical-pricing.ts  (vertical-banner)
 */

import {
  MAST_ROUTE_META,
  MAST_SIZES,
  MAST_SKUS,
  MAST_WEIGHTS_GRAMS,
  MAST_STD_TIERS,
  MAST_OVERSEAS_TIERS,
  resolveMastRoute,
  toMastSize,
  mastTierPrice,
} from "./mast-pricing";
import {
  VERTICAL_ROUTE_META,
  VERTICAL_SIZES,
  VERTICAL_SKUS,
  VERTICAL_WEIGHTS_GRAMS,
  VERTICAL_TIERS,
  resolveVerticalRoute,
  toVerticalSize,
  verticalTierPrice,
} from "./vertical-pricing";

export type RectRouteMeta = {
  material: "ciclo" | "hemptex";
  deliveryId: string;
  label: string;
  leadLabel: string;
  moq: number;
};

export type RectFinishing = {
  id: string;
  name: string;
  note: string;
  /** Smallest size id (a value from `sizes`) this option is offered at, e.g.
   *  "100x150". Undefined → available for every size. Drives the Step 5
   *  size-gating in Configurator.tsx (data-driven, no slug-specific logic). */
  minSize?: string;
};

export type RectConfig = {
  slug: string;
  /** Size ids in display order — used as both `data-fc-id` and the visible label. */
  sizes: string[];
  /** Delivery route ids in display order. */
  routeOrder: string[];
  routeMeta: Record<string, RectRouteMeta>;
  /** Quantity tiers the server renders (one card each). */
  qtyTiers: number[];
  /** Optional bulk tier set + the route that uses it (mast overseas). */
  altTiers?: number[];
  altRoute?: string;
  /** Code-driven finishing options. Empty → fall through to the DB/beach config step. */
  finishing: RectFinishing[];
  resolveRoute(material: string | null, deliveryId: string | null): string | null;
  toSize(raw: string | null | undefined): string | null;
  /** Size ids the given route actually carries (a subset of `sizes`). Drives
   *  the Step "Select Size" gating in Configurator.tsx — e.g. the mast overseas
   *  (India) Hemptex route offers only 2 of the 6 sizes. */
  sizesFor(route: string): string[];
  tierPrice(route: string, size: string, qty: number): number | null;
  skuFor(route: string, size: string): string | null;
  weightFor(route: string, size: string): number | null;
};

// Mast Flags finishing options (fixed; see skills/mast-flags.md). Clips +
// Grommets are only offered at 100x150 cm and above — `minSize` gates them out
// of the Finishing step for smaller flags; the note mirrors the same rule.
const MAST_FINISHING: RectFinishing[] = [
  { id: "rope-loop", name: "Rope & Loop", note: "Available for all sizes" },
  { id: "clips", name: "Clips", note: "100×150 cm and above", minSize: "100x150" },
  { id: "grommets", name: "Grommets", note: "100×150 cm and above", minSize: "100x150" },
];

const MAST_CONFIG: RectConfig = {
  slug: "mast-flags",
  sizes: MAST_SIZES,
  routeOrder: Object.keys(MAST_ROUTE_META),
  routeMeta: MAST_ROUTE_META,
  qtyTiers: [...MAST_STD_TIERS],
  altTiers: [...MAST_OVERSEAS_TIERS],
  altRoute: "hemptex-overseas",
  finishing: MAST_FINISHING,
  resolveRoute: (m, d) => resolveMastRoute(m, d),
  toSize: (raw) => toMastSize(raw),
  sizesFor: (r) => Object.keys(MAST_SKUS[r as keyof typeof MAST_SKUS] ?? {}),
  tierPrice: (r, s, q) =>
    mastTierPrice(r as Parameters<typeof mastTierPrice>[0], s as Parameters<typeof mastTierPrice>[1], q),
  skuFor: (r, s) =>
    MAST_SKUS[r as keyof typeof MAST_SKUS]?.[s as keyof (typeof MAST_SKUS)[keyof typeof MAST_SKUS]] ?? null,
  weightFor: (r, s) =>
    MAST_WEIGHTS_GRAMS[r as keyof typeof MAST_WEIGHTS_GRAMS]?.[
      s as keyof (typeof MAST_WEIGHTS_GRAMS)[keyof typeof MAST_WEIGHTS_GRAMS]
    ] ?? null,
};

const VERTICAL_CONFIG: RectConfig = {
  slug: "vertical-banner",
  sizes: VERTICAL_SIZES,
  routeOrder: Object.keys(VERTICAL_ROUTE_META),
  routeMeta: VERTICAL_ROUTE_META,
  qtyTiers: [...VERTICAL_TIERS],
  // No bulk tiers, no code-driven finishing — vertical banners fall through to
  // the DB Configuration step (none defined → step is simply skipped).
  finishing: [],
  resolveRoute: (m, d) => resolveVerticalRoute(m, d),
  toSize: (raw) => toVerticalSize(raw),
  sizesFor: (r) => Object.keys(VERTICAL_SKUS[r as keyof typeof VERTICAL_SKUS] ?? {}),
  tierPrice: (r, s, q) =>
    verticalTierPrice(
      r as Parameters<typeof verticalTierPrice>[0],
      s as Parameters<typeof verticalTierPrice>[1],
      q,
    ),
  skuFor: (r, s) =>
    VERTICAL_SKUS[r as keyof typeof VERTICAL_SKUS]?.[
      s as keyof (typeof VERTICAL_SKUS)[keyof typeof VERTICAL_SKUS]
    ] ?? null,
  weightFor: (r, s) =>
    VERTICAL_WEIGHTS_GRAMS[r as keyof typeof VERTICAL_WEIGHTS_GRAMS]?.[
      s as keyof (typeof VERTICAL_WEIGHTS_GRAMS)[keyof typeof VERTICAL_WEIGHTS_GRAMS]
    ] ?? null,
};

const RECT_CONFIGS: Record<string, RectConfig> = {
  "mast-flags": MAST_CONFIG,
  "vertical-banner": VERTICAL_CONFIG,
};

/** Returns the rectangular-flag config for a slug, or null for non-rect flags. */
export function getRectConfig(slug: string | null | undefined): RectConfig | null {
  if (!slug) return null;
  return RECT_CONFIGS[slug] ?? null;
}
