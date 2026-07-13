/**
 * Per-piece price tables for Beach Flags, encoded from the PDF
 * "Developer Implementation Document: Beach Flags & Accessories".
 *
 * Three modules, picked by (material, delivery routing):
 *   - china       Module 1 — CiCLO® Made in China.            3 weeks. Cheap.
 *   - interflagNl Module 2 — CiCLO® Made in NL (Interflag).   5 working days. €€.
 *   - hemptexNl   Module 3 — Hemptex® NL.                     3 weeks. Premium hemp.
 *
 * Prices are ex. VAT, per piece, for the corresponding quantity tier.
 */

export type Shape = "feather" | "square";
export type Size = "small" | "medium" | "large";
export type ModuleKey = "china" | "interflagNl" | "hemptexNl";

/** Quantity tiers (in display order) used by all three modules. */
export const QUANTITY_TIERS = [1, 5, 10, 25, 50, 100] as const;
export type QuantityTier = (typeof QUANTITY_TIERS)[number];

type TierRow = Record<QuantityTier, number>;
type ShapeSizeTable = Record<Shape, Record<Size, TierRow>>;

export const PRICE_MODULES: Record<ModuleKey, ShapeSizeTable> = {
  // Module 1 — CiCLO® Made in China, 3 weeks lead time.
  china: {
    feather: {
      small: { 1: 13.88, 5: 13.11, 10: 12.34, 25: 11.57, 50: 10.79, 100: 10.02 },
      medium: { 1: 20.5, 5: 19.36, 10: 18.22, 25: 17.09, 50: 15.95, 100: 14.81 },
      large: { 1: 31.43, 5: 29.68, 10: 27.94, 25: 26.19, 50: 24.44, 100: 22.7 },
    },
    square: {
      small: { 1: 11.99, 5: 11.32, 10: 10.66, 25: 9.99, 50: 9.32, 100: 8.66 },
      medium: { 1: 17.95, 5: 16.95, 10: 15.95, 25: 14.96, 50: 13.96, 100: 12.96 },
      large: { 1: 24.17, 5: 22.83, 10: 21.49, 25: 20.15, 50: 18.8, 100: 17.46 },
    },
  },
  // Module 2 — CiCLO® Made in NL (Interflag), 5 working days.
  interflagNl: {
    feather: {
      small: { 1: 13.82, 5: 13.3, 10: 12.78, 25: 12.26, 50: 11.75, 100: 11.23 },
      medium: { 1: 22.85, 5: 21.99, 10: 21.13, 25: 20.27, 50: 19.42, 100: 18.56 },
      large: { 1: 31.49, 5: 30.31, 10: 29.13, 25: 27.95, 50: 26.76, 100: 25.58 },
    },
    square: {
      small: { 1: 12.1, 5: 11.65, 10: 11.19, 25: 10.74, 50: 10.28, 100: 9.83 },
      medium: { 1: 17.47, 5: 16.82, 10: 16.16, 25: 15.51, 50: 14.85, 100: 14.2 },
      large: { 1: 24.86, 5: 23.93, 10: 23.0, 25: 22.06, 50: 21.13, 100: 20.2 },
    },
  },
  // Module 3 — Hemptex® NL, 3 weeks. Qty 50 and Qty 100 share the same price
  // per the PDF table (no further discount past 50).
  hemptexNl: {
    feather: {
      small: { 1: 71.93, 5: 66.89, 10: 61.86, 25: 55.38, 50: 49.63, 100: 49.63 },
      medium: {
        1: 118.88,
        5: 110.56,
        10: 102.24,
        25: 91.54,
        50: 82.03,
        100: 82.03,
      },
      large: {
        1: 163.84,
        5: 152.37,
        10: 140.9,
        25: 126.15,
        50: 113.05,
        100: 113.05,
      },
    },
    square: {
      small: { 1: 62.94, 5: 58.53, 10: 54.13, 25: 48.46, 50: 43.43, 100: 43.43 },
      medium: { 1: 90.91, 5: 84.55, 10: 78.18, 25: 70.0, 50: 62.73, 100: 62.73 },
      large: {
        1: 129.37,
        5: 120.31,
        10: 111.26,
        25: 99.62,
        50: 89.27,
        100: 89.27,
      },
    },
  },
};

/** Stitch fee per piece (applies to Hemptex only — never to CiCLO orders). */
export const STITCH_FEE_HEMPTEX = 0;

/**
 * Flat "Custom costs" fee — a fixed order-handling / setup charge that covers the
 * labour of kicking off production (print setup, admin, Intervlag coordination).
 * Applies ONCE PER ORDER whenever the cart contains ≥1 custom flag, regardless
 * of how many custom lines / designs / pieces it has; RTB-only orders pay
 * nothing. It is an ORDER-LEVEL fee — never fold it into a custom line's
 * per-unit price or a configurator line's `totals`. Shown ex-VAT like every
 * other line (VAT is added on top). Owner-confirmed 2026-07-01. See handoff §18.
 */
export const ORDER_FEE_EUR = 25;
export const ORDER_FEE_CENTS = ORDER_FEE_EUR * 100;

// ---------------------------------------------------------------------------
// Catalog SKUs for Beach Flags. Same SKU across all three production modules
// per the source PDF — "EXP" is a literal prefix that does NOT encode
// routing. Six fixed codes, indexed by (shape, size). The Intervlag
// fulfillment SKU is a separate format computed in src/lib/intervlag-skus.ts.
// See skills/skuSetup.md.
// ---------------------------------------------------------------------------

export const BEACH_FLAG_SKUS: Record<Shape, Record<Size, string>> = {
  feather: {
    small: "BEACH-EXP-FE-S",
    medium: "BEACH-EXP-FE-M",
    large: "BEACH-EXP-FE-L",
  },
  square: {
    small: "BEACH-EXP-SQ-S",
    medium: "BEACH-EXP-SQ-M",
    large: "BEACH-EXP-SQ-L",
  },
};

// ---------------------------------------------------------------------------
// Beach Flag weights in grams, by (shape, size). Same weight across all
// three production modules — the supplier-quoted values from the PDF
// ("Feather Small (200 gram)" etc.) apply identically to Feather and Square
// at each size (owner-confirmed 2026-06-15). See skills/unit_measurement.md.
// ---------------------------------------------------------------------------

export const BEACH_FLAG_WEIGHTS_GRAMS: Record<Shape, Record<Size, number>> = {
  feather: { small: 200, medium: 300, large: 400 },
  square:  { small: 200, medium: 300, large: 400 },
};

/** Flag dimensions in cm — used in tier card sub-labels so the customer
 *  can see what physical size their selection translates to.
 *  Note: China module uses slightly different feather dimensions; NL modules
 *  share dimensions. */
export const FLAG_DIMENSIONS: Record<ModuleKey, Record<Shape, Record<Size, string>>> = {
  china: {
    feather: { small: "60 x 220 cm", medium: "70 x 315 cm", large: "80 x 430 cm" },
    square: { small: "75 x 150 cm", medium: "75 x 240 cm", large: "75 x 340 cm" },
  },
  interflagNl: {
    feather: { small: "60 x 240 cm", medium: "70 x 340 cm", large: "80 x 410 cm" },
    square: { small: "70 x 180 cm", medium: "70 x 260 cm", large: "70 x 370 cm" },
  },
  hemptexNl: {
    feather: { small: "60 x 240 cm", medium: "70 x 340 cm", large: "80 x 410 cm" },
    square: { small: "70 x 180 cm", medium: "70 x 260 cm", large: "70 x 370 cm" },
  },
};

/** Resolve which module applies to a given material + delivery routing.
 *  - Hemptex® → always Hemptex NL (Module 3) — no routing needed.
 *  - CiCLO® + Interflag NL (delivery id "express") → Module 2.
 *  - CiCLO® + Chinese Production (delivery id "standard") → Module 1.
 *  Returns null if material is unset OR if CiCLO® is picked but the user
 *  hasn't chosen a delivery routing yet — the caller should hide prices
 *  rather than guess. */
export function resolveModule(
  material: string | null,
  deliveryId: string | null,
): ModuleKey | null {
  if (material === "hemptex") return "hemptexNl";
  if (material === "ciclo") {
    if (deliveryId === "express") return "interflagNl";
    if (deliveryId === "standard") return "china";
    return null;
  }
  return null;
}

/**
 * Production lead time per module, in CALENDAR days — used to estimate the
 * customer's delivery date on the invoice. interflagNl ("5 working days") ≈ 7
 * calendar days; china + hemptexNl are both 3 weeks = 21 days. Mirrors the Job
 * Order's `targetDeliveryFromRoute` so the customer ETA and the production
 * target stay consistent.
 */
export const MODULE_LEAD_DAYS: Record<ModuleKey, number> = {
  china: 21,
  interflagNl: 7,
  hemptexNl: 21,
};

/** Human lead-time label per module (invoice copy). */
export const MODULE_LEAD_LABEL: Record<ModuleKey, string> = {
  china: "3 weeks",
  interflagNl: "5 working days",
  hemptexNl: "3 weeks",
};

/** Coerce a model name (e.g. "Feather", "Square Beach Flag") to a shape key. */
export function toShape(modelName: string | null | undefined): Shape | null {
  if (!modelName) return null;
  const n = modelName.toLowerCase();
  if (n.includes("feather")) return "feather";
  if (n.includes("square")) return "square";
  return null;
}

/** Coerce a size name or mini-label to a size key. */
export function toSize(
  sizeName: string | null | undefined,
  miniLabel?: string | null,
): Size | null {
  const candidates = [sizeName, miniLabel].filter(Boolean) as string[];
  for (const raw of candidates) {
    const n = raw.toLowerCase();
    if (n.includes("small") || /\bs\b/.test(n)) return "small";
    if (n.includes("medium") || /\bm\b/.test(n)) return "medium";
    if (n.includes("large") || /\bl\b/.test(n)) return "large";
  }
  return null;
}

/** Look up the per-piece price for a tier. Returns null when any input is
 *  unknown or the table has no entry — caller should fall back to the
 *  existing DOM/DB price. */
export function getTierPrice(
  module: ModuleKey,
  shape: Shape,
  size: Size,
  tier: number,
): number | null {
  const row = PRICE_MODULES[module]?.[shape]?.[size];
  if (!row) return null;
  // Snap to the closest tier ≤ requested quantity (matches custom-quantity
  // logic in QuoteWidget).
  const sorted = [...QUANTITY_TIERS].sort((a, b) => a - b);
  let price: number | null = null;
  for (const t of sorted) {
    if (tier >= t) price = row[t];
  }
  return price;
}

/** Same as getTierPrice but typed to the canonical tier set, for the
 *  pre-built pricing cards. */
export function getCanonicalTierPrice(
  module: ModuleKey,
  shape: Shape,
  size: Size,
  tier: QuantityTier,
): number {
  return PRICE_MODULES[module][shape][size][tier];
}

// ---------------------------------------------------------------------------
// Module 4 — Standalone accessories (PDF page 7-8). Fixed selling price per
// piece, ex. VAT. These render in the existing accessories grid alongside
// (or instead of) anything seeded in the DB.
// ---------------------------------------------------------------------------

export type StandaloneAccessory = {
  sku: string;
  name: string;
  price: number;
};

export const MODULE_4_ACCESSORIES: StandaloneAccessory[] = [
  { sku: "ACC-BASE-BLK", name: "Black Cross Base", price: 27.0 },
  { sku: "ACC-BASE-MET", name: "Metal Cross Base", price: 28.0 },
  { sku: "ACC-PLATE-5", name: "Base Plate 5kg", price: 31.0 },
  { sku: "ACC-PLATE-15", name: "Base Plate 15kg", price: 70.0 },
  { sku: "ACC-PARA-BLK", name: "Parasol Base Black", price: 33.0 },
  { sku: "ACC-PARA-WHT", name: "Parasol Base White", price: 40.0 },
  { sku: "ACC-SPIKE", name: "Ground Spike", price: 11.0 },
  { sku: "ACC-SCREW", name: "Ground Screw", price: 14.0 },
  { sku: "ACC-BAG-GRY", name: "Water Bag Grey", price: 7.0 },
  { sku: "ACC-BAG-BLK", name: "Water Bag Black", price: 8.0 },
  { sku: "ACC-ROTOR", name: "Rotator", price: 8.0 },
];

// ---------------------------------------------------------------------------
// Hardware Add-on Triggers — per-flag surcharges that depend on the chosen
// production module. The PDF defines two separate menus:
//   - China (Module 1): independent checkboxes for Frame and Bag.
//   - NL (Modules 2 & 3): a single mutually-exclusive choice between
//     Frame Only and Full Set (Frame + Bag).
// ---------------------------------------------------------------------------

export type HardwareAddon = {
  id: string;
  name: string;
  price: number;
};

export type HardwareAddonMenu = {
  /** "multi" = independent checkboxes; "single" = mutually-exclusive radio. */
  mode: "multi" | "single";
  options: HardwareAddon[];
};

export const HARDWARE_ADDONS: Record<ModuleKey, HardwareAddonMenu> = {
  china: {
    mode: "multi",
    options: [
      { id: "frame-china", name: "Frame", price: 22.95 },
      { id: "bag-china", name: "Bag", price: 8.5 },
    ],
  },
  interflagNl: {
    mode: "single",
    options: [
      { id: "frame-only-nl", name: "Frame Only", price: 24.95 },
      { id: "full-set-nl", name: "Full Set (Frame + Bag)", price: 38.95 },
    ],
  },
  hemptexNl: {
    mode: "single",
    options: [
      { id: "frame-only-nl", name: "Frame Only", price: 24.95 },
      { id: "full-set-nl", name: "Full Set (Frame + Bag)", price: 38.95 },
    ],
  },
};
