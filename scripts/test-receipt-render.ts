/** Throwaway: confirm the receipt tracking block (5.2) renders only when set. */
import { renderCustomerInvoice } from "../src/lib/email-templates";

const base = {
  reference: "BF-T",
  dateIssued: "26 June 2026",
  currency: "EUR",
  lines: [{ name: "Flag", details: [], quantity: 1, lineTotal: 50 }],
  itemsSubtotal: 50,
  cartWeightLabel: "1 kg",
  shippingLabel: "Shipping",
  shippingValue: "€5.00",
  total: 55,
  logoUrl: "https://x/logo.png",
};

const withT = renderCustomerInvoice({
  ...base,
  trackingUrl: "https://track.example/abc",
  trackingCarrier: "PostNL",
}).html;
const without = renderCustomerInvoice(base).html;

const ok =
  withT.includes("Track shipment") &&
  withT.includes("https://track.example/abc") &&
  withT.includes("PostNL") &&
  !without.includes("Track shipment");

console.log("tracking present when set:", withT.includes("Track shipment"));
console.log("carrier shown:", withT.includes("PostNL"));
console.log("hidden when absent:", !without.includes("Track shipment"));
if (!ok) process.exit(1);
console.log("\nOK — tracking block renders conditionally.");
