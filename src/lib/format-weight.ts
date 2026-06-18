/**
 * Format a weight stored in grams (integer) for customer display.
 *
 * Canonical storage unit across the app is integer grams. This helper is the
 * ONLY place that converts to a human-readable string — no inlined `< 1000`
 * checks in JSX, no ad-hoc kg/g math elsewhere.
 *
 *   formatWeight(null)   === ""
 *   formatWeight(0)      === ""        (treat 0 the same as "unknown")
 *   formatWeight(250)    === "250 g"
 *   formatWeight(1000)   === "1 kg"
 *   formatWeight(1200)   === "1.2 kg"
 *   formatWeight(15000)  === "15 kg"
 *
 * See skills/unit_measurement.md.
 */
export function formatWeight(grams: number | null | undefined): string {
  if (grams == null || grams <= 0) return "";
  if (grams < 1000) return `${grams} g`;
  const kg = grams / 1000;
  // Show one decimal only when there's a fractional kg amount.
  return `${kg.toFixed(grams % 1000 === 0 ? 0 : 1)} kg`;
}
