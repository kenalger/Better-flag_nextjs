/**
 * Country code → shipping zone classifier.
 *
 * Zones come from the PDF "Shipping & Logistics Matrix" (page 10):
 *   Zone 1 — NL/BE
 *   Zone 2 — EU (rest of the supported list)
 *   Zone 3 — Rest of World (US, CA, ...)
 *
 * The `ALLOWED_COUNTRIES` list is the single source of truth: the /checkout
 * country `<select>` and the Stripe Customer shipping pre-fill both import it
 * from here. Keep additions / removals one-shot — never duplicate this list
 * in another file.
 *
 * See skills/weightAndShipping.md (Decisions #2 + locked country list).
 */

export type ShippingZone = 1 | 2 | 3;

export type AllowedCountry = {
  code: string;
  name: string;
  zone: ShippingZone;
};

export const ALLOWED_COUNTRIES: AllowedCountry[] = [
  { code: "NL", name: "Netherlands",    zone: 1 },
  { code: "BE", name: "Belgium",        zone: 1 },
  { code: "DE", name: "Germany",        zone: 2 },
  { code: "FR", name: "France",         zone: 2 },
  { code: "GB", name: "United Kingdom", zone: 2 },
  { code: "IE", name: "Ireland",        zone: 2 },
  { code: "ES", name: "Spain",          zone: 2 },
  { code: "IT", name: "Italy",          zone: 2 },
  { code: "AT", name: "Austria",        zone: 2 },
  { code: "DK", name: "Denmark",        zone: 2 },
  { code: "SE", name: "Sweden",         zone: 2 },
  { code: "NO", name: "Norway",         zone: 2 },
  { code: "FI", name: "Finland",        zone: 2 },
  { code: "PT", name: "Portugal",       zone: 2 },
  { code: "PL", name: "Poland",         zone: 2 },
  { code: "CZ", name: "Czechia",        zone: 2 },
  { code: "LU", name: "Luxembourg",     zone: 2 },
  { code: "CH", name: "Switzerland",    zone: 2 },
  { code: "US", name: "United States",  zone: 3 },
  { code: "CA", name: "Canada",         zone: 3 },
];

const BY_CODE = new Map(ALLOWED_COUNTRIES.map((c) => [c.code, c]));

export function zoneFor(countryCode: string | null | undefined): ShippingZone {
  if (!countryCode) return 3;
  const hit = BY_CODE.get(countryCode.toUpperCase());
  return hit ? hit.zone : 3;
}

/** Short human label for the purple Order Summary row.
 *  Matches the PDF column headers ("Zone 1 (NL/BE)", etc.). */
export function zoneLabel(zone: ShippingZone): string {
  if (zone === 1) return "NL/BE";
  if (zone === 2) return "EU";
  return "Rest of World";
}
