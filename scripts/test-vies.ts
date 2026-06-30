/**
 * Tests for src/lib/vies.ts.
 *   npx tsx scripts/test-vies.ts
 * Deterministic assertions run offline (parse + NOT_EU/MALFORMED short-circuits).
 * A best-effort LIVE VIES call runs at the end and only prints (never fails the
 * suite — "service unavailable" is a valid, expected outcome per spec §9).
 */
import { parseVatNumber, validateEuVat } from "../src/lib/vies";

let passed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (!cond) {
    console.error(`✗ ${name}`, detail ?? "");
    process.exit(1);
  }
  passed++;
  console.log(`✓ ${name}`);
}

async function main() {
  // --- parseVatNumber (pure) ---
  check("parse NL with suffix letters", JSON.stringify(parseVatNumber("NL862032763B01")) === JSON.stringify({ countryCode: "NL", number: "862032763B01" }));
  check("parse strips spaces/dots", JSON.stringify(parseVatNumber("de 123.456.789")) === JSON.stringify({ countryCode: "DE", number: "123456789" }));
  check("parse Greece EL → GR", parseVatNumber("EL123456789")?.countryCode === "GR");
  check("parse too short → null", parseVatNumber("A1") === null);
  check("parse no country prefix → null", parseVatNumber("12345") === null);
  check("parse empty → null", parseVatNumber("") === null);

  // --- validateEuVat guards (no network) ---
  let r = await validateEuVat("123");
  check("malformed → valid false, error MALFORMED", !r.valid && r.error === "MALFORMED");

  r = await validateEuVat("US123456");
  check("US → NOT_EU (no reverse charge), service available", !r.valid && r.error === "NOT_EU" && r.serviceAvailable);

  r = await validateEuVat("GB123456789");
  check("GB → NOT_EU (post-Brexit, NOT an EU VAT number)", !r.valid && r.error === "NOT_EU");

  r = await validateEuVat("CH1234567");
  check("CH → NOT_EU", !r.valid && r.error === "NOT_EU");

  console.log(`\n${passed} deterministic assertions passed.`);

  // --- best-effort LIVE smoke (network; never fails the suite) ---
  console.log("\nLive VIES smoke (best-effort):");
  try {
    const live = await validateEuVat("NL862032763B01", { timeoutMs: 8000 });
    console.log("  NL862032763B01 →", JSON.stringify(live));
    if (!live.serviceAvailable) console.log("  (VIES unreachable here — graceful-failure path exercised, OK.)");
    else if (live.valid) console.log("  (Confirmed valid — HTTP plumbing works.)");
    else console.log(`  (VIES reachable, returned not-valid: ${live.error}.)`);
  } catch (e) {
    console.log("  live call threw (should never happen — module must not throw):", e);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
