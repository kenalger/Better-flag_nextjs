/**
 * Intervlag (Probo's print partner) SKU mapping.
 *
 * SKU format: PRODUCT-MATERIAL-SIZE-QUANTITY-TURNAROUND-[FINISHING]
 *   e.g. RV-115-150x100-1-3-[WLK+L]
 *
 *   PRODUCT     RV  rechte vlag (straight flag)
 *               BN  banier
 *               ST  staande vlag
 *               PD  peesdoek
 *               SP  spandoek
 *               BF  beachflag
 *
 *   MATERIAL    115 = 115 gr/m² glanspolyester (default)
 *               230 = 230 gr/m² displaypolyester (for beachflags)
 *
 *   SIZE        custom (e.g. 150x100) for flags / banners,
 *               preset codes (S, M, L) for beachflags.
 *
 *   QUANTITY    integer count.
 *
 *   TURNAROUND  number of working days, per Intervlag's traject table.
 *
 *   FINISHING   bracketed list of finishing/accessory codes, e.g. [WLK+L].
 *
 * The codes below are PLACEHOLDERS pending Intervlag's official mapping
 * sheet. Replace each value once they hand it over and the rest of the
 * pipeline (XML generation + order storage) keeps working.
 */

export type ProductCode =
  | "RV" // rechte vlag
  | "BN" // banier
  | "ST" // staande vlag
  | "PD" // peesdoek
  | "SP" // spandoek
  | "BF"; // beachflag

// Map our custom-flag slugs (the ones in Webflow + Supabase) to Intervlag
// product codes. Anything not listed falls back to RV (rechte vlag).
//
// TODO(intervlag): confirm each mapping with Intervlag before going live.
const FLAG_SLUG_TO_PRODUCT: Record<string, ProductCode> = {
  "mast-flags": "RV",
  "vertical-banner": "BN",
  "facade-flags": "BN",
  "car-flags": "RV",
  "boat-flags": "RV",
  "beach-flags": "BF",
  "kiosk-flags": "BF",
  "waving-flags": "RV",
  "pennants-flags": "RV",
  "construction-banner": "SP",
  "tablecloth": "SP",
  "table-flags": "RV",
  "bunting": "BN",
  "detection-port-covers": "PD",
  "fence-banner": "SP",
  "tifos-large-scale-banners": "SP",
  "flagpoles": "RV",
};

// Material defaults — beach uses heavier polyester, everything else 115gsm.
// TODO(intervlag): confirm material codes with Intervlag.
const FLAG_SLUG_TO_MATERIAL: Record<string, string> = {
  "beach-flags": "230",
  "kiosk-flags": "230",
};

// Beachflag size presets → Intervlag size codes.
// TODO(intervlag): replace once Intervlag confirms the size code per shape.
const BEACHFLAG_SIZE_CODES: Record<string, string> = {
  S: "S",
  M: "M",
  L: "L",
  XL: "XL",
};

/** Build the SIZE component of the SKU. */
export function sizeCode(flagSlug: string, sizeName: string | null): string {
  if (!sizeName) return "0";
  const upper = sizeName.trim().toUpperCase();
  if (FLAG_SLUG_TO_PRODUCT[flagSlug] === "BF") {
    return BEACHFLAG_SIZE_CODES[upper] ?? upper;
  }
  // For non-beach flags, sizes typically come as `100x150` style strings.
  return sizeName.replace(/\s+/g, "").replace(/cm/i, "");
}

/** Map a configuration name (e.g. "Flag + Frame") to a finishing code. */
// TODO(intervlag): confirm finishing tokens. Default to empty bracket.
const CONFIG_FINISHING: Record<string, string[]> = {
  "Flag Only": [],
  // Beach Flags Base Configuration labels (page.tsx#BASE_CONFIG_OPTIONS).
  "Include Frame": ["FRAME"],
  "Complete Set (Frame + Bag)": ["FRAME", "BAG"],
  // Legacy DB configuration names (kept for back-compat with older orders).
  "Flag + Frame": ["FRAME"],
  "Luxury Set": ["FRAME", "BAG"],
};

/** Map an accessory name to its Intervlag finishing token. */
// TODO(intervlag): confirm tokens.
const ACCESSORY_FINISHING: Record<string, string> = {
  "Sturdy fold-out stand with rotator": "STAND-ROT",
  "Beachpole carrying bag": "BAG",
  "Black parasol base with rotator": "BLK-PARA-ROT",
  "Cross base with rotator": "CROSS-ROT",
  "Foldable V-shaped tire support": "V-TIRE",
  "Foot plate with rotator 15 kg": "FP15-ROT",
  "Foot plate with rotator 5.4 kg": "FP54-ROT",
  "Ground peg with rotator": "PEG-ROT",
  "Ground plug with rotator": "PLUG-ROT",
  "Metal stand with rotator": "META-ROT",
  "Parasol base - Black": "PARA-BLK",
  "Parasol base - White": "PARA-WHT",
  "Parasol base white with rotator": "PARA-WHT-ROT",
  "Rotator for foot plate": "FP-ROT",
  "Wall mounting beach flag 0°": "WALL-0",
  "Wall mounting beach flag 25°": "WALL-25",
  "Wall mounting beach flag 90°": "WALL-90",
  "Water bag black": "WB-BLK",
  "Water bag gray": "WB-GRY",
  "Rotator": "ROT",
};

export type SkuParts = {
  product: ProductCode;
  material: string;
  size: string;
  quantity: number;
  turnaround: number;
  finishing: string[];
};

export function buildSkuParts(args: {
  flagSlug: string;
  sizeName: string | null;
  quantity: number;
  configurationName: string | null;
  accessoryNames: string[];
  turnaroundDays: number;
}): SkuParts {
  const product = FLAG_SLUG_TO_PRODUCT[args.flagSlug] ?? "RV";
  const material = FLAG_SLUG_TO_MATERIAL[args.flagSlug] ?? "115";
  const size = sizeCode(args.flagSlug, args.sizeName);
  const finishing = [
    ...(CONFIG_FINISHING[args.configurationName ?? ""] ?? []),
    ...args.accessoryNames
      .map((n) => ACCESSORY_FINISHING[n])
      .filter((c): c is string => Boolean(c)),
  ];
  return {
    product,
    material,
    size,
    quantity: args.quantity,
    turnaround: args.turnaroundDays,
    finishing,
  };
}

export function formatSku(parts: SkuParts): string {
  const finishing = parts.finishing.length > 0
    ? `[${parts.finishing.join("+")}]`
    : "[]";
  return `${parts.product}-${parts.material}-${parts.size}-${parts.quantity}-${parts.turnaround}-${finishing}`;
}
