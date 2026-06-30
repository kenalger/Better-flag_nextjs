/**
 * EU member states + their STANDARD VAT rate, for EU OSS destination VAT on B2C
 * sales (Checkout & Payments spec §2).
 *
 * ⚠️ This is DELIBERATELY SEPARATE from `shipping-zones.ts`. Shipping zones are
 * not EU-VAT membership: `ALLOWED_COUNTRIES` lists GB / NO / CH in shipping
 * Zone 2, but none of them are in the EU for VAT (GB is post-Brexit). Using a
 * shipping zone to decide VAT would produce legally wrong invoices — the exact
 * failure the spec warns about. EU membership lives only here.
 *
 * ⚠️ TODO(accountant): the rates below are STANDARD rates as a starting point
 * (≈2026) and MUST be verified/signed off before go-live. VAT rates change
 * (e.g. Finland 24→25.5% in 2024, Estonia 20→22→24%). Reduced rates for specific
 * goods are NOT modelled — flags are standard-rated. Also confirm the EU OSS
 * threshold treatment (below the €10k OSS threshold a micro-seller charges
 * origin/NL VAT, not destination); this table assumes destination/OSS per spec.
 */

export const HOME_COUNTRY = "NL";

/** EU-27 member state ISO-3166-1 alpha-2 → standard VAT rate in basis points. */
export const EU_VAT_RATES_BP: Record<string, number> = {
  AT: 2000, // Austria
  BE: 2100, // Belgium
  BG: 2000, // Bulgaria
  HR: 2500, // Croatia
  CY: 1900, // Cyprus
  CZ: 2100, // Czechia
  DK: 2500, // Denmark
  EE: 2400, // Estonia (verify — recent increases)
  FI: 2550, // Finland (25.5% from Sep 2024 — verify)
  FR: 2000, // France
  DE: 1900, // Germany
  GR: 2400, // Greece
  HU: 2700, // Hungary
  IE: 2300, // Ireland
  IT: 2200, // Italy
  LV: 2100, // Latvia
  LT: 2100, // Lithuania
  LU: 1700, // Luxembourg
  MT: 1800, // Malta
  NL: 2100, // Netherlands (home)
  PL: 2300, // Poland
  PT: 2300, // Portugal
  RO: 1900, // Romania
  SK: 2300, // Slovakia
  SI: 2200, // Slovenia
  ES: 2100, // Spain
  SE: 2500, // Sweden
};

/** True only for EU-27 member states (VAT sense, NOT shipping zone). */
export function isEuCountry(code: string | null | undefined): boolean {
  return !!code && code.toUpperCase() in EU_VAT_RATES_BP;
}

/** Standard destination VAT rate (bp) for an EU country, or null if non-EU. */
export function euStandardRateBp(code: string | null | undefined): number | null {
  if (!code) return null;
  const r = EU_VAT_RATES_BP[code.toUpperCase()];
  return r ?? null;
}
