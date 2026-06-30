/**
 * THE tax resolver — the single source of truth for VAT on an order
 * (Checkout & Payments spec §2). If this is wrong, invoices are *legally* wrong,
 * so all VAT decisions flow through this one pure function. No rate math lives
 * anywhere else.
 *
 * Spec §2 decision table (worldwide):
 *
 *   Buyer                                   | VAT charged            | Note
 *   ----------------------------------------|------------------------|--------------------------
 *   Consumer (B2C), NL / EU                 | Destination VAT (OSS)  | standard
 *   Business in NL                          | NL VAT 21%             | standard
 *   Business in EU (not NL), VALID VAT no.  | 0% — reverse charge    | reverse-charged (Art. 196)
 *   Business in EU, invalid / no VAT no.    | charge VAT (standard)  | standard  (→ destination VAT)
 *   Any buyer outside the EU                | 0% — export            | export, DDU
 *
 * Hard rules (spec §9): NEVER apply reverse charge unless the VAT number is
 * VIES-confirmed (`vatValidated`) — otherwise fall back to charging VAT. The
 * VIES lookup happens upstream and sets `vatValidated`; this function only trusts
 * that flag, it does not call the network.
 *
 * Prices in this codebase are stored EX. VAT (see pricing-modules.ts etc.), so
 * the input subtotal is ex-VAT and VAT is computed on top. Presentation
 * (showing B2C an incl-VAT figure) is a display concern for the caller.
 *
 * ⚠️ Rates come from `eu-vat-rates.ts` and need accountant sign-off (TODO there).
 */

import { HOME_COUNTRY, isEuCountry, euStandardRateBp } from "./eu-vat-rates";

export type TaxInput = {
  /** Is this a business order (the "Order as a business" toggle is ON)? */
  isBusiness: boolean;
  /** Buyer destination country, ISO-3166-1 alpha-2 (delivery country). */
  buyerCountry: string;
  /** Raw VAT/tax number as entered (may be non-EU free text). */
  vatNumber?: string | null;
  /** TRUE only when VIES has confirmed the EU VAT number. Never trust a raw
   *  number — only this flag gates reverse charge. */
  vatValidated?: boolean;
  /** Order subtotal EX. VAT, in cents (sum of line subtotals; shipping included
   *  if the seller VATs shipping — caller decides what goes in). */
  subtotalExclVatCents: number;
};

export type TaxOutcome =
  | "destination_vat" // B2C, or NL business, or EU business w/o valid VAT
  | "reverse_charge" //  EU business (not NL) with VIES-valid VAT
  | "export"; //         any buyer outside the EU

export type TaxResult = {
  /** VAT rate applied, in basis points (0 for reverse charge / export). */
  vatRateBp: number;
  /** VAT amount in cents (0 for reverse charge / export). */
  vatAmountCents: number;
  /** Grand total incl. VAT, in cents (= subtotal + vatAmount). */
  totalInclVatCents: number;
  /** Invoice note text (spec §2 "Invoice note" column). Empty for plain standard. */
  note: string;
  /** True when VAT is reverse-charged to an EU business. */
  reverseCharge: boolean;
  /** True when the sale is an export outside the EU (0% + DDU). */
  exported: boolean;
  /** Which branch fired — for tests / debugging / audit. */
  outcome: TaxOutcome;
};

const REVERSE_CHARGE_NOTE = "VAT reverse-charged (Art. 196 EU VAT Directive)";
const EXPORT_NOTE =
  "Export 0% VAT. Import duties & taxes payable by buyer (DDU)";

function vatOnCents(subtotalCents: number, rateBp: number): number {
  return Math.round((subtotalCents * rateBp) / 10000);
}

/**
 * Resolve the VAT treatment for an order. Pure — same input, same output.
 */
export function resolveTax(input: TaxInput): TaxResult {
  const country = (input.buyerCountry || "").toUpperCase();
  const subtotal = Math.max(0, Math.round(input.subtotalExclVatCents));

  // 1) Any buyer outside the EU → 0% export (applies to B2C and B2B alike).
  if (!isEuCountry(country)) {
    return {
      vatRateBp: 0,
      vatAmountCents: 0,
      totalInclVatCents: subtotal,
      note: EXPORT_NOTE,
      reverseCharge: false,
      exported: true,
      outcome: "export",
    };
  }

  // 2) EU business OUTSIDE NL with a VIES-validated VAT number → 0% reverse
  //    charge. Never without validation (spec §9 — fall through to charge VAT).
  if (
    input.isBusiness &&
    country !== HOME_COUNTRY &&
    input.vatValidated === true
  ) {
    return {
      vatRateBp: 0,
      vatAmountCents: 0,
      totalInclVatCents: subtotal,
      note: REVERSE_CHARGE_NOTE,
      reverseCharge: true,
      exported: false,
      outcome: "reverse_charge",
    };
  }

  // 3) Everything else inside the EU → destination VAT (OSS):
  //    - B2C consumer (NL or EU),
  //    - business in NL (NL 21% = NL destination rate),
  //    - EU business without a valid VAT number (charge VAT, standard).
  //    `euStandardRateBp` is non-null here because isEuCountry(country) is true.
  const rateBp = euStandardRateBp(country) ?? 0;
  const vat = vatOnCents(subtotal, rateBp);
  return {
    vatRateBp: rateBp,
    vatAmountCents: vat,
    totalInclVatCents: subtotal + vat,
    note: "",
    reverseCharge: false,
    exported: false,
    outcome: "destination_vat",
  };
}

/** Format a rate (bp) as the invoice's VAT label, e.g. 2100 → "21,00%". */
export function vatLabelFromBp(rateBp: number): string {
  return `${(rateBp / 100).toFixed(2).replace(".", ",")}%`;
}
