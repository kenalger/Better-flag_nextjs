/**
 * Catalog SKU builder.
 *
 * This is the customer-visible product identification SKU (the thing that
 * shows on cart lines, receipts, ops cross-references). It is NOT the
 * Intervlag fulfillment SKU — that lives in `src/lib/intervlag-skus.ts` and
 * has a different format and a different purpose.
 *
 * For Beach Flags, the 6 codes are deterministic from `(shape, size)` per
 * the source PDF "Developer Implementation Document: Beach Flags &
 * Accessories":
 *
 *   BEACH-EXP-{FE|SQ}-{S|M|L}
 *
 * "EXP" is a LITERAL prefix — the same code appears in all three production
 * modules (China / Interflag NL / Hemptex NL) with different physical
 * dimensions. The SKU does NOT encode routing; that's carried on the order
 * line separately.
 *
 * For RTB SKUs, the catalog SKU is whatever the Webflow editor types into
 * the `sku` field on the SKU row — read directly from `skus.sku_code` in
 * the DB. RTB does NOT go through this builder.
 *
 * Future families (mast flags, banners, accessories with computed codes)
 * plug into the discriminated union below.
 *
 * See skills/skuSetup.md for the full spec.
 */

import type { Shape, Size } from "./pricing-modules";

export type BeachFlagSkuInput = {
  family: "beach";
  shape: Shape; // "feather" | "square"
  size: Size;  // "small" | "medium" | "large"
};

export type CatalogSkuInput = BeachFlagSkuInput;

const SHAPE_CODE: Record<Shape, string> = { feather: "FE", square: "SQ" };
const SIZE_CODE: Record<Size, string> = { small: "S", medium: "M", large: "L" };

export function buildCatalogSku(input: CatalogSkuInput): string {
  if (input.family === "beach") {
    return `BEACH-EXP-${SHAPE_CODE[input.shape]}-${SIZE_CODE[input.size]}`;
  }
  // Exhaustiveness guard — adding a new family forces a TS compile error here.
  throw new Error(
    `Unsupported SKU family: ${(input as { family: string }).family}`,
  );
}
