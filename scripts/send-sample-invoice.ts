/**
 * Throwaway: send a sample customer invoice (HTML email + PDF attachment) to a
 * test address so we can eyeball the refreshed design. Run with:
 *   npx tsx --env-file=.env.local scripts/send-sample-invoice.ts <email>
 */
import { sendCustomerInvoiceEmail, type InvoiceSnapshotItem } from "../src/lib/customer-invoice";

const to = process.argv[2] || "kadimaymay.mhi@gmail.com";

const items: InvoiceSnapshotItem[] = [
  {
    kind: "custom",
    flagName: "Custom Beach Flag",
    flagSlug: "beach-flags",
    quantity: 25,
    unitAmount: 1840, // €18.40 / piece
    currency: "EUR",
    catalogSku: "BEACH-EXP-SQ-M",
    weightGrams: 200,
    imageUrl: null,
    selections: {
      model: { id: "square", name: "Sign (Square)" },
      material: { id: "ciclo", name: "CiCLO® Recycled Polyester" },
      size: { id: "m", name: "Medium (75 × 150 cm)" },
      configuration: { id: "double", name: "Double-sided" },
      pricing: { quantity: 25 },
      delivery: { id: "standard", name: "Standard production" },
      accessories: [{ name: "Ground spike", quantity: 25 }],
    },
  },
  {
    kind: "rtb",
    skuName: "Pole — 4m fibreglass",
    productName: "Telescopic Flag Pole (4 m)",
    quantity: 2,
    unitAmount: 3600, // €36.00 each
    currency: "EUR",
    imageUrl: null,
  },
];

// items subtotal: 25*18.40 + 2*36.00 = 460 + 72 = 532.00 ; shipping 12.50 → 544.50
const itemsCents = 25 * 1840 + 2 * 3600;
const shippingCents = 1250;

async function main() {
  console.log(`Sending sample invoice to ${to} …`);
  const res = await sendCustomerInvoiceEmail({
    reference: "BF-SAMPLE-0626",
    customerEmail: to,
    customerName: "Sample Customer",
    shipTo: "Sample Customer\nRonde Tocht 11\n1507CC Zaandam\nNetherlands",
    items,
    currency: "EUR",
    totalCents: itemsCents + shippingCents,
    shippingCents,
    shippingKind: "fixed",
    zone: 2,
    totalWeightGrams: 25 * 200,
    siteUrl: "https://betterflags.eu",
  });
  console.log("Result:", res);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
