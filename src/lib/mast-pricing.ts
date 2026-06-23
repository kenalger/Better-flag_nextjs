/**
 * Per-piece price tables + routing for MAST FLAGS (rectangular), encoded from
 * the owner's spec (see skills/mast-flags.md). Self-contained — does NOT touch
 * the Beach Flags tables in pricing-modules.ts.
 *
 * Four production routes, picked by (material, deliveryId):
 *   ciclo-nl          CiCLO® Express, NL production, 3–5 days.   (SKU MAST-EXP-*)
 *   ciclo-china       CiCLO® China, 3 weeks.                     (SKU MAST-VAL-*)
 *   hemptex-nl        Hemptex® Netherlands, 4 weeks.             (SKU HEM-NL-*)
 *   hemptex-overseas  Hemptex® overseas (Portugal 2mo / India    (SKU HEM-IN-*)
 *                     6–8wk per source), MOQ 100, only 2 sizes,
 *                     bulk tiers 100/200/500/1000.
 *
 * Prices are ex. VAT, per piece, for the corresponding quantity tier.
 */

export type MastSize =
  | "20x30"
  | "30x45"
  | "60x90"
  | "100x150"
  | "150x225"
  | "200x300";

export type MastRoute = "ciclo-nl" | "ciclo-china" | "hemptex-nl" | "hemptex-overseas";

/** Sizes in display order. */
export const MAST_SIZES: MastSize[] = [
  "20x30",
  "30x45",
  "60x90",
  "100x150",
  "150x225",
  "200x300",
];

/** Standard quantity tiers (3 of the 4 routes). */
export const MAST_STD_TIERS = [1, 5, 10, 25, 50, 100] as const;
/** Overseas (Hemptex India/Portugal) bulk tiers — MOQ 100. */
export const MAST_OVERSEAS_TIERS = [100, 200, 500, 1000] as const;

/** Tier set per route. */
export function mastTiers(route: MastRoute): readonly number[] {
  return route === "hemptex-overseas" ? MAST_OVERSEAS_TIERS : MAST_STD_TIERS;
}

type TierRow = Record<number, number>;
type SizeTable = Partial<Record<MastSize, TierRow>>;

export const MAST_PRICES: Record<MastRoute, SizeTable> = {
  // 1. CiCLO® Express — NL, 3–5 days.
  "ciclo-nl": {
    "20x30":   { 1: 2.78,   5: 2.53,  10: 1.81,  25: 1.81,  50: 1.34,  100: 1.23 },
    "30x45":   { 1: 3.96,   5: 3.6,   10: 2.88,  25: 2.82,  50: 2.16,  100: 1.94 },
    "60x90":   { 1: 9.89,   5: 8.99,  10: 8.3,   25: 6.62,  50: 5.82,  100: 5.74 },
    "100x150": { 1: 23.58,  5: 21.44, 10: 16.93, 25: 15.55, 50: 15.26, 100: 15.2 },
    "150x225": { 1: 42.47,  5: 38.61, 10: 33.47, 25: 33.47, 50: 33.18, 100: 33.09 },
    "200x300": { 1: 133.85, 5: 64.43, 10: 36.32, 25: 36.32, 50: 36.32, 100: 36.32 },
  },
  // 2. CiCLO® China — 3 weeks.
  "ciclo-china": {
    "20x30":   { 1: 1.84,   5: 1.78,   10: 1.64,  25: 1.54,  50: 1.44,  100: 1.33 },
    "30x45":   { 1: 3.06,   5: 2.95,   10: 2.72,  25: 2.55,  50: 2.38,  100: 2.21 },
    "60x90":   { 1: 4.86,   5: 4.69,   10: 4.33,  25: 4.06,  50: 3.79,  100: 3.52 },
    "100x150": { 1: 10.57,  5: 10.2,   10: 9.4,   25: 8.81,  50: 8.22,  100: 7.63 },
    "150x225": { 1: 25.49,  5: 24.6,   10: 22.66, 25: 21.25, 50: 19.83, 100: 18.41 },
    "200x300": { 1: 133.85, 5: 112.5,  10: 64.43, 25: 54.8,  50: 45.56, 100: 36.32 },
  },
  // 3. Hemptex® Netherlands — 4 weeks.
  "hemptex-nl": {
    "20x30":   { 1: 3.0,    5: 2.79,   10: 2.58,   25: 2.31,   50: 2.07,   100: 2.07 },
    "30x45":   { 1: 6.74,   5: 6.27,   10: 5.8,    25: 5.19,   50: 4.65,   100: 4.65 },
    "60x90":   { 1: 26.97,  5: 25.08,  10: 23.2,   25: 20.77,  50: 18.61,  100: 18.61 },
    "100x150": { 1: 74.93,  5: 69.68,  10: 64.44,  25: 57.7,   50: 51.7,   100: 51.7 },
    "150x225": { 1: 168.58, 5: 156.78, 10: 144.98, 25: 129.81, 50: 116.32, 100: 116.32 },
    "200x300": { 1: 305.7,  5: 284.3,  10: 262.9,  25: 235.39, 50: 210.93, 100: 210.93 },
  },
  // 4. Hemptex® overseas — MOQ 100, only 2 sizes, bulk tiers.
  "hemptex-overseas": {
    "100x150": { 100: 27.63, 200: 24.6,  500: 21.38, 1000: 18.51 },
    "150x225": { 100: 44.96, 200: 40.03, 500: 34.79, 1000: 30.11 },
  },
};

/** Per-piece weight in grams, by route + size (China fabric is heavier; the
 *  overseas Hemptex route reuses the Hemptex-NL weights for its 2 sizes). */
export const MAST_WEIGHTS_GRAMS: Record<MastRoute, Partial<Record<MastSize, number>>> = {
  "ciclo-nl":   { "20x30": 20,  "30x45": 30,  "60x90": 80,  "100x150": 200, "150x225": 450, "200x300": 800 },
  "ciclo-china":{ "20x30": 137, "30x45": 146, "60x90": 195, "100x150": 310, "150x225": 535, "200x300": 850 },
  "hemptex-nl": { "20x30": 20,  "30x45": 30,  "60x90": 80,  "100x150": 200, "150x225": 450, "200x300": 800 },
  "hemptex-overseas": { "100x150": 200, "150x225": 450 },
};

/** Catalog SKU per route + size. */
export const MAST_SKUS: Record<MastRoute, Partial<Record<MastSize, string>>> = {
  "ciclo-nl":   skuMap("MAST-EXP", MAST_SIZES),
  "ciclo-china":skuMap("MAST-VAL", MAST_SIZES),
  "hemptex-nl": skuMap("HEM-NL", MAST_SIZES),
  "hemptex-overseas": skuMap("HEM-IN", ["100x150", "150x225"]),
};

function skuMap(prefix: string, sizes: MastSize[]): Partial<Record<MastSize, string>> {
  const out: Partial<Record<MastSize, string>> = {};
  for (const s of sizes) out[s] = `${prefix}-${s.replace("x", "")}`;
  return out;
}

/** Route metadata for the configurator + invoices. */
export const MAST_ROUTE_META: Record<
  MastRoute,
  { material: "ciclo" | "hemptex"; deliveryId: string; label: string; leadLabel: string; leadDays: number; moq: number }
> = {
  "ciclo-nl":         { material: "ciclo",   deliveryId: "ciclo-nl",         label: "3–5 Days · NL Production (Express)",      leadLabel: "3–5 working days", leadDays: 5,  moq: 1 },
  "ciclo-china":      { material: "ciclo",   deliveryId: "ciclo-china",      label: "3 Weeks · China Production",              leadLabel: "3 weeks",          leadDays: 21, moq: 1 },
  "hemptex-nl":       { material: "hemptex", deliveryId: "hemptex-nl",       label: "4 Weeks · Netherlands Production",        leadLabel: "4 weeks",          leadDays: 28, moq: 1 },
  "hemptex-overseas": { material: "hemptex", deliveryId: "hemptex-overseas", label: "2 Months · Portugal Production (MOQ 100)", leadLabel: "2 months",        leadDays: 60, moq: 100 },
};

/** Delivery routes offered for a given material (mast shows TWO per material). */
export function mastRoutesForMaterial(material: string | null): MastRoute[] {
  if (material === "ciclo") return ["ciclo-nl", "ciclo-china"];
  if (material === "hemptex") return ["hemptex-nl", "hemptex-overseas"];
  return [];
}

/** Resolve the active route from (material, deliveryId). null until both known. */
export function resolveMastRoute(
  material: string | null,
  deliveryId: string | null,
): MastRoute | null {
  if (!material || !deliveryId) return null;
  const r = deliveryId as MastRoute;
  if (MAST_ROUTE_META[r] && MAST_ROUTE_META[r].material === material) return r;
  return null;
}

/** Sizes available for a route (overseas Hemptex offers only 2). */
export function mastSizesForRoute(route: MastRoute): MastSize[] {
  return Object.keys(MAST_PRICES[route]) as MastSize[];
}

/** Coerce a size name / mini-label (e.g. "100x150 cm", "100 x 150") to a MastSize. */
export function toMastSize(raw: string | null | undefined): MastSize | null {
  if (!raw) return null;
  const compact = raw.toLowerCase().replace(/\s|cm/g, "").replace(/×/g, "x");
  return MAST_SIZES.find((s) => compact.includes(s)) ?? null;
}

/** Per-piece price for a route+size, snapped to the largest tier ≤ qty.
 *  Returns null when the route doesn't carry that size or qty is below MOQ. */
export function mastTierPrice(
  route: MastRoute,
  size: MastSize,
  qty: number,
): number | null {
  const row = MAST_PRICES[route]?.[size];
  if (!row) return null;
  const tiers = [...mastTiers(route)].sort((a, b) => a - b);
  if (qty < tiers[0]) return null; // below MOQ / smallest tier
  let price: number | null = null;
  for (const t of tiers) if (qty >= t) price = row[t] ?? price;
  return price;
}
