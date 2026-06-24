/**
 * Per-piece price tables + routing for VERTICAL BANNERS (rectangular, portrait).
 * Encoded verbatim from the owner's spec — PDF Modules 6/7/8. Self-contained:
 * does NOT touch the Beach Flags tables (pricing-modules.ts) or the Mast Flags
 * tables (mast-pricing.ts). Structurally identical to mast (size + route, no
 * model) so both share the generic rect engine in rect-flags.ts.
 *
 * Three production routes, picked by (material, deliveryId):
 *   ciclo-china   Module 6 — CiCLO® China, 3 weeks.          (SKU VBAN-VAL-*)
 *   ciclo-nl      Module 7 — CiCLO® Netherlands, 3–5 days.   (SKU VBAN-EXP-*)
 *   hemptex-nl    Module 8 — Hemptex® Netherlands, 4 weeks.  (SKU VBAN-HEM-*)
 *
 * Only two sizes; only the standard quantity ladder (1/5/10/25/50/100). Prices
 * are ex. VAT, per piece, for the corresponding quantity tier.
 */

export type VerticalSize = "100x300" | "150x450";

export type VerticalRoute = "ciclo-china" | "ciclo-nl" | "hemptex-nl";

/** Sizes in display order. */
export const VERTICAL_SIZES: VerticalSize[] = ["100x300", "150x450"];

/** Standard quantity tiers (all three routes use the same ladder). */
export const VERTICAL_TIERS = [1, 5, 10, 25, 50, 100] as const;

type TierRow = Record<number, number>;
type SizeTable = Partial<Record<VerticalSize, TierRow>>;

export const VERTICAL_PRICES: Record<VerticalRoute, SizeTable> = {
  // Module 6 — CiCLO® China, 3 weeks.
  "ciclo-china": {
    "100x300": { 1: 21.36, 5: 20.5,  10: 18.98, 25: 17.8,  50: 16.6,  100: 15.42 },
    "150x450": { 1: 47.76, 5: 46.0,  10: 42.45, 25: 40.0,  50: 37.25, 100: 34.49 },
  },
  // Module 7 — CiCLO® Netherlands, 3–5 days.
  "ciclo-nl": {
    "100x300": { 1: 75.0,   5: 60.0,  10: 45.0,   25: 36.0,  50: 32.73, 100: 30.0 },
    "150x450": { 1: 160.5,  5: 135.0, 10: 101.25, 25: 81.0,  50: 73.64, 100: 67.5 },
  },
  // Module 8 — Hemptex® Netherlands, 4 weeks.
  "hemptex-nl": {
    "100x300": { 1: 149.85, 5: 149.85, 10: 139.36, 25: 128.87, 50: 115.38, 100: 103.4 },
    "150x450": { 1: 337.16, 5: 337.16, 10: 313.56, 25: 289.96, 50: 259.62, 100: 232.64 },
  },
};

/** Per-piece weight in grams, by route + size. The spec gives "Weight (Est.)"
 *  for the China module only (0.490 kg / 0.940 kg); the NL CiCLO and Hemptex
 *  routes reuse those figures as a conservative estimate until the supplier
 *  confirms. TODO(weight): confirm NL CiCLO + Hemptex per-piece weights. */
export const VERTICAL_WEIGHTS_GRAMS: Record<
  VerticalRoute,
  Partial<Record<VerticalSize, number>>
> = {
  "ciclo-china": { "100x300": 490, "150x450": 940 },
  "ciclo-nl":    { "100x300": 490, "150x450": 940 },
  "hemptex-nl":  { "100x300": 490, "150x450": 940 },
};

/** Catalog SKU per route + size (e.g. VBAN-VAL-100300). */
export const VERTICAL_SKUS: Record<VerticalRoute, Partial<Record<VerticalSize, string>>> = {
  "ciclo-china": skuMap("VBAN-VAL"),
  "ciclo-nl":    skuMap("VBAN-EXP"),
  "hemptex-nl":  skuMap("VBAN-HEM"),
};

function skuMap(prefix: string): Partial<Record<VerticalSize, string>> {
  const out: Partial<Record<VerticalSize, string>> = {};
  for (const s of VERTICAL_SIZES) out[s] = `${prefix}-${s.replace("x", "")}`;
  return out;
}

/** Route metadata for the configurator + invoices. Keys are in display order:
 *  CiCLO NL (express) → CiCLO China → Hemptex NL. */
export const VERTICAL_ROUTE_META: Record<
  VerticalRoute,
  { material: "ciclo" | "hemptex"; deliveryId: string; label: string; leadLabel: string; leadDays: number; moq: number }
> = {
  "ciclo-nl":    { material: "ciclo",   deliveryId: "ciclo-nl",    label: "3–5 Days · NL Production (Express)", leadLabel: "3–5 working days", leadDays: 5,  moq: 1 },
  "ciclo-china": { material: "ciclo",   deliveryId: "ciclo-china", label: "3 Weeks · China Production",         leadLabel: "3 weeks",          leadDays: 21, moq: 1 },
  "hemptex-nl":  { material: "hemptex", deliveryId: "hemptex-nl",  label: "4 Weeks · Netherlands Production",   leadLabel: "4 weeks",          leadDays: 28, moq: 1 },
};

/** Delivery routes offered for a given material. CiCLO → NL + China; Hemptex → NL. */
export function verticalRoutesForMaterial(material: string | null): VerticalRoute[] {
  if (material === "ciclo") return ["ciclo-nl", "ciclo-china"];
  if (material === "hemptex") return ["hemptex-nl"];
  return [];
}

/** Resolve the active route from (material, deliveryId). null until both known. */
export function resolveVerticalRoute(
  material: string | null,
  deliveryId: string | null,
): VerticalRoute | null {
  if (!material || !deliveryId) return null;
  const r = deliveryId as VerticalRoute;
  if (VERTICAL_ROUTE_META[r] && VERTICAL_ROUTE_META[r].material === material) return r;
  return null;
}

/** Coerce a size name / mini-label (e.g. "100x300 cm", "100 × 300") to a VerticalSize. */
export function toVerticalSize(raw: string | null | undefined): VerticalSize | null {
  if (!raw) return null;
  const compact = raw.toLowerCase().replace(/\s|cm/g, "").replace(/×/g, "x");
  return VERTICAL_SIZES.find((s) => compact.includes(s)) ?? null;
}

/** Per-piece price for a route+size, snapped to the largest tier ≤ qty.
 *  Returns null when the route doesn't carry that size or qty is below 1. */
export function verticalTierPrice(
  route: VerticalRoute,
  size: VerticalSize,
  qty: number,
): number | null {
  const row = VERTICAL_PRICES[route]?.[size];
  if (!row) return null;
  const tiers = [...VERTICAL_TIERS].sort((a, b) => a - b);
  if (qty < tiers[0]) return null;
  let price: number | null = null;
  for (const t of tiers) if (qty >= t) price = row[t] ?? price;
  return price;
}
