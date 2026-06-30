import { NextResponse } from "next/server";
import { validateEuVat } from "@/lib/vies";

/**
 * EU VAT validation endpoint (Checkout & Payments spec §2, step 1.5).
 *
 * The B2B checkout calls this when the customer enters/blurs the VAT-number
 * field. It wraps `validateEuVat()` (VIES) and returns the result so the UI can
 * show "valid / invalid / couldn't check" and the server total can later switch
 * to reverse-charge (step 1.6).
 *
 * Scope of THIS step: validate + return only. It does NOT persist `vat_validated`
 * yet — that flag lands with the B2B order columns (step 3.5) so we don't touch
 * the schema out of order. The resolver (`tax-resolver.ts`) only trusts a
 * server-confirmed `valid: true`; the client result is advisory UX.
 *
 * Spec §9: a "couldn't check" (VIES down / network) returns `valid: false` with
 * `serviceAvailable: false` — never a silent pass to reverse charge.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const vatNumber =
    body && typeof body === "object" && "vatNumber" in body
      ? String((body as { vatNumber: unknown }).vatNumber ?? "")
      : "";

  if (!vatNumber.trim()) {
    return NextResponse.json({ error: "MISSING_VAT_NUMBER" }, { status: 400 });
  }

  const result = await validateEuVat(vatNumber);

  // 200 in all cases — "invalid" and "couldn't check" are normal outcomes the
  // client renders, not HTTP errors. The `valid` flag is the contract.
  return NextResponse.json({
    valid: result.valid,
    serviceAvailable: result.serviceAvailable,
    countryCode: result.countryCode,
    vatNumber: result.vatNumber,
    name: result.name ?? null,
    error: result.error ?? null,
  });
}
