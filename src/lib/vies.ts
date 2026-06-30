/**
 * EU VIES VAT-number validation (Checkout & Payments spec §2, step 1.4).
 *
 * Confirms an EU VAT number against the European Commission's VIES service. The
 * resolver (`tax-resolver.ts`) only reverse-charges when `vatValidated === true`,
 * and this module is the ONLY thing allowed to set that flag.
 *
 * Spec §9 hard rule: NEVER treat a number as valid unless VIES *confirms* it.
 * Every failure mode — network error, timeout, member-state service down,
 * malformed input, non-EU number — returns `valid: false`. A "couldn't check"
 * is reported via `serviceAvailable: false` so the UI can say "try again" rather
 * than "invalid", but it still must NOT enable reverse charge.
 *
 * Pure I/O wrapper: no price math, no persistence. The caller (1.5,
 * `/api/vat/validate`) decides what to store.
 */

import { isEuCountry } from "./eu-vat-rates";

// VIES REST API (replaces the legacy SOAP endpoint).
const VIES_REST =
  "https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number";

const DEFAULT_TIMEOUT_MS = 8000;

export type ViesResult = {
  /** TRUE only when VIES positively confirms the number. Gates reverse charge. */
  valid: boolean;
  /** FALSE when the check couldn't complete (network / VIES down) — distinct
   *  from a definitive "invalid". Either way `valid` stays false. */
  serviceAvailable: boolean;
  /** ISO country code parsed from the input (e.g. "DE"; Greece normalised to GR). */
  countryCode: string;
  /** The number part, without the country prefix. */
  vatNumber: string;
  /** Registered trader name, when VIES returns it on a valid result. */
  name?: string | null;
  /** Registered address, when VIES returns it on a valid result. */
  address?: string | null;
  /** Machine reason: MALFORMED | NOT_EU | a VIES userError | HTTP_x | NETWORK | TIMEOUT. */
  error?: string | null;
};

/**
 * Split a raw VAT string into an ISO country code + the number part.
 * Accepts spaces / dots / dashes. Normalises Greece's "EL" → "GR".
 * Returns null when there's no leading 2-letter country code.
 */
export function parseVatNumber(
  raw: string,
): { countryCode: string; number: string } | null {
  const cleaned = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^([A-Z]{2})([A-Z0-9]{2,})$/.exec(cleaned);
  if (!m) return null;
  // VIES uses "EL" for Greece; the rest of the app uses ISO "GR".
  const iso = m[1] === "EL" ? "GR" : m[1];
  return { countryCode: iso, number: m[2] };
}

/** ISO → the code VIES expects (Greece is the only divergence). */
function viesCountryCode(iso: string): string {
  return iso === "GR" ? "EL" : iso;
}

/**
 * Validate an EU VAT number via VIES. Never throws — failures resolve to
 * `valid: false`.
 *
 * NOTE: Northern Ireland ("XI") VAT numbers are valid in VIES but not modelled
 * here (UK is treated as export). TODO if NI B2B becomes a real case.
 */
export async function validateEuVat(
  raw: string,
  opts: { timeoutMs?: number } = {},
): Promise<ViesResult> {
  const parsed = parseVatNumber(raw);
  if (!parsed) {
    return {
      valid: false,
      serviceAvailable: true,
      countryCode: "",
      vatNumber: "",
      error: "MALFORMED",
    };
  }
  const { countryCode, number } = parsed;

  // VIES only covers EU member states. A non-EU "VAT/tax number" is accepted as
  // free text upstream but can never be VIES-confirmed.
  if (!isEuCountry(countryCode)) {
    return {
      valid: false,
      serviceAvailable: true,
      countryCode,
      vatNumber: number,
      error: "NOT_EU",
    };
  }

  try {
    const res = await fetch(VIES_REST, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        countryCode: viesCountryCode(countryCode),
        vatNumber: number,
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });

    if (!res.ok) {
      return {
        valid: false,
        serviceAvailable: false,
        countryCode,
        vatNumber: number,
        error: `HTTP_${res.status}`,
      };
    }

    const data = (await res.json()) as {
      valid?: boolean;
      isValid?: boolean;
      name?: string | null;
      address?: string | null;
      userError?: string | null;
    };

    const confirmed = data.valid === true || data.isValid === true;
    if (confirmed) {
      return {
        valid: true,
        serviceAvailable: true,
        countryCode,
        vatNumber: number,
        name: data.name ?? null,
        address: data.address ?? null,
      };
    }

    // Not confirmed. Distinguish "genuinely invalid" from "service couldn't
    // answer" (member-state down / rate-limited) for nicer UX — but `valid`
    // stays false in both cases.
    const userError = typeof data.userError === "string" ? data.userError : null;
    const unavailable =
      !!userError &&
      /UNAVAILABLE|TIMEOUT|SERVICE|MS_MAX|GLOBAL_MAX|BUSY|IP_BLOCKED/i.test(
        userError,
      );
    return {
      valid: false,
      serviceAvailable: !unavailable,
      countryCode,
      vatNumber: number,
      error: userError ?? "INVALID",
    };
  } catch (err) {
    const timeout = err instanceof Error && err.name === "TimeoutError";
    return {
      valid: false,
      serviceAvailable: false,
      countryCode,
      vatNumber: number,
      error: timeout ? "TIMEOUT" : "NETWORK",
    };
  }
}
