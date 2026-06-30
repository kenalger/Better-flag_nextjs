/**
 * Lightweight assertion tests for src/lib/tax-resolver.ts (no test runner in repo).
 *   npx tsx scripts/test-tax-resolver.ts
 * Exits non-zero on the first failure.
 */
import { resolveTax, vatLabelFromBp } from "../src/lib/tax-resolver";

let passed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (!cond) {
    console.error(`✗ ${name}`, detail ?? "");
    process.exit(1);
  }
  passed++;
  console.log(`✓ ${name}`);
}

const S = 100_00; // €100.00 ex-VAT subtotal

// Row 1: Consumer NL → destination VAT 21%
let r = resolveTax({ isBusiness: false, buyerCountry: "NL", subtotalExclVatCents: S });
check("B2C NL → 21% destination", r.outcome === "destination_vat" && r.vatRateBp === 2100 && r.vatAmountCents === 2100 && r.totalInclVatCents === 12100, r);

// Row 1: Consumer DE → destination VAT 19%
r = resolveTax({ isBusiness: false, buyerCountry: "DE", subtotalExclVatCents: S });
check("B2C DE → 19% destination", r.outcome === "destination_vat" && r.vatRateBp === 1900 && r.vatAmountCents === 1900, r);

// Row 2: Business in NL → NL 21%
r = resolveTax({ isBusiness: true, buyerCountry: "NL", vatNumber: "NL862032763B01", vatValidated: true, subtotalExclVatCents: S });
check("B2B NL → 21%", r.outcome === "destination_vat" && r.vatRateBp === 2100, r);

// Row 3: Business in EU (DE), valid VAT → 0% reverse charge
r = resolveTax({ isBusiness: true, buyerCountry: "DE", vatNumber: "DE123456789", vatValidated: true, subtotalExclVatCents: S });
check("B2B DE valid VAT → reverse charge 0%", r.outcome === "reverse_charge" && r.vatRateBp === 0 && r.vatAmountCents === 0 && r.reverseCharge && r.note.includes("reverse-charged"), r);

// Row 4: Business in EU (DE), INVALID/unvalidated VAT → charge destination VAT (19%)
r = resolveTax({ isBusiness: true, buyerCountry: "DE", vatNumber: "DE000", vatValidated: false, subtotalExclVatCents: S });
check("B2B DE unvalidated VAT → charge 19% (NOT reverse charge)", r.outcome === "destination_vat" && r.vatRateBp === 1900 && !r.reverseCharge, r);

// Row 4 edge: VAT number present but vatValidated omitted → must NOT reverse charge
r = resolveTax({ isBusiness: true, buyerCountry: "FR", vatNumber: "FR123", subtotalExclVatCents: S });
check("B2B FR VAT present but not validated → charge 20%", r.outcome === "destination_vat" && r.vatRateBp === 2000 && !r.reverseCharge, r);

// Row 5: Any buyer outside EU (US) → 0% export
r = resolveTax({ isBusiness: false, buyerCountry: "US", subtotalExclVatCents: S });
check("B2C US → export 0% + DDU note", r.outcome === "export" && r.vatRateBp === 0 && r.exported && r.note.includes("DDU"), r);

r = resolveTax({ isBusiness: true, buyerCountry: "US", vatNumber: "US-EIN", vatValidated: false, subtotalExclVatCents: S });
check("B2B US → export 0%", r.outcome === "export" && r.exported, r);

// CRITICAL: GB is shipping Zone 2 but NON-EU → must be export, NOT EU VAT.
r = resolveTax({ isBusiness: false, buyerCountry: "GB", subtotalExclVatCents: S });
check("B2C GB (zone 2 but non-EU) → export 0%, NOT 20% EU VAT", r.outcome === "export" && r.exported && r.vatRateBp === 0, r);

// CRITICAL: Norway / Switzerland also zone 2 but non-EU → export.
r = resolveTax({ isBusiness: true, buyerCountry: "CH", vatNumber: "CHE-123", vatValidated: false, subtotalExclVatCents: S });
check("B2B CH (zone 2 but non-EU) → export 0%", r.outcome === "export" && r.exported, r);

// EU business in NL never reverse-charges (home country) even if validated.
r = resolveTax({ isBusiness: true, buyerCountry: "NL", vatNumber: "NL862032763B01", vatValidated: true, subtotalExclVatCents: S });
check("B2B NL validated → still 21% (no reverse charge at home)", r.outcome === "destination_vat" && !r.reverseCharge, r);

// Label formatting
check("vatLabelFromBp(2100) → 21,00%", vatLabelFromBp(2100) === "21,00%");
check("vatLabelFromBp(0) → 0,00%", vatLabelFromBp(0) === "0,00%");

console.log(`\nAll ${passed} assertions passed.`);
