/**
 * Shipping rate matrix from PDF "Developer Implementation Document: Beach
 * Flags & Accessories", section "3. Shipping & Logistics Matrix" (page 10).
 *
 * Rate cells are taken VERBATIM from the PDF. Do not "round" or "tidy" — any
 * change here must match the PDF row exactly.
 *
 * See skills/weightAndShipping.md (locked Decisions #3 + #4).
 */

import type { ShippingZone } from "./shipping-zones";
import { zoneLabel } from "./shipping-zones";

/** A row in the matrix. `upToGrams` is the INCLUSIVE upper bound for the
 *  bracket; null = unbounded (terminal row). Rate cells are either a fixed
 *  EUR price, "carrier" (billed after order, Decision #3), or "manual" (Cart
 *  Interceptor gate, Decision #7). */
export type WeightBracket = {
  upToGrams: number | null;
  label: string;
  rates: Record<ShippingZone, number | "carrier" | "manual">;
};

export const SHIPPING_RATE_BRACKETS: WeightBracket[] = [
  { upToGrams:   250, label: "0 – 250 g",   rates: { 1: 6.15, 2:  8.50, 3: 16.50 } },
  { upToGrams:   500, label: "250 – 500 g", rates: { 1: 6.90, 2:  9.50, 3: 19.80 } },
  { upToGrams:  1000, label: "500 g – 1 kg",rates: { 1: 7.80, 2: 10.00, 3: 22.20 } },
  { upToGrams:  2000, label: "1 – 2 kg",    rates: { 1: 9.20, 2: 13.50, 3: 23.95 } },
  { upToGrams: 10000, label: "2 – 10 kg",   rates: { 1: "carrier", 2: "carrier", 3: "manual" } },
];

export type ShippingQuote =
  | { kind: "fixed";   eur: number; bracket: WeightBracket; zone: ShippingZone }
  | { kind: "carrier"; bracket: WeightBracket | null;       zone: ShippingZone }
  | { kind: "manual";  bracket: WeightBracket | null;       zone: ShippingZone };

/**
 * Pick the matrix row for `weightGrams` (smallest bracket whose `upToGrams`
 * is ≥ the weight) and resolve to the zone-specific rate.
 *
 * Weights over 10 kg fall through past the matrix. The Cart Interceptor rule
 * (PDF) is **Zone 3 + over 2 kg ONLY** — so an over-matrix weight forces a
 * `manual` quote ONLY for Zone 3. Zones 1 & 2 stay "standard operation" with
 * instant payment active, billed as a `carrier` rate after the order. This is
 * what makes `kind === "manual"` equivalent to the interceptor trigger
 * everywhere (checkout gate + request-quote server). See skills/cartInterceptor.md.
 */
export function quoteShipping(
  weightGrams: number,
  zone: ShippingZone,
): ShippingQuote {
  for (const b of SHIPPING_RATE_BRACKETS) {
    if (b.upToGrams === null || weightGrams <= b.upToGrams) {
      const v = b.rates[zone];
      if (v === "carrier") return { kind: "carrier", bracket: b, zone };
      if (v === "manual")  return { kind: "manual",  bracket: b, zone };
      return { kind: "fixed", eur: v, bracket: b, zone };
    }
  }
  // Over the matrix (>10 kg): Zone 3 → manual quote (interceptor); Zones 1 & 2
  // → carrier rate (instant payment stays active, per the PDF).
  return zone === 3
    ? { kind: "manual", bracket: null, zone }
    : { kind: "carrier", bracket: null, zone };
}

/** Format the quote for the Order Summary line. Returns the value-side
 *  string only — the row label ("Shipping (Zone N — <label>)") is rendered
 *  separately by the caller so the zone tag formats once. */
export function formatShippingValue(quote: ShippingQuote, currency = "EUR"): string {
  if (quote.kind === "fixed") {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
    }).format(quote.eur);
  }
  if (quote.kind === "carrier") return "Carrier rate — billed after order";
  return "Manual quote required";
}

/** Label for the row prefix — "Shipping (Zone 1 — NL/BE)" etc. */
export function shippingRowLabel(quote: ShippingQuote): string {
  return `Shipping (Zone ${quote.zone} — ${zoneLabel(quote.zone)})`;
}
