/**
 * Throwaway: render the SAME document as a quote and as an invoice (due + paid)
 * to ./tmp-docs so the owner can eyeball that quote → invoice keeps one design.
 *   npx tsx scripts/render-sample-docs.ts
 */
import { writeFileSync, mkdirSync } from "fs";
import {
  buildQuotationPdf,
  buildInvoicePdf,
  type QuotationOrder,
} from "../src/lib/quotation";

const order: QuotationOrder = {
  reference: "BF-SAMPLE-2041",
  quoteNumber: "Q-2041",
  currency: "EUR",
  customer_name: "Acme Flags B.V.",
  customer_email: "buyer@acme.example",
  // Grand total INCL VAT (574.50 ex-VAT + 21% = 695.15) so the invoice shows the
  // Subtotal / VAT / Total breakdown driven by the vat_meta line below.
  amount_total_cents: 69515,
  created_at: "2026-06-26T10:00:00.000Z",
  items: [
    {
      kind: "custom",
      flagName: "Custom Beach Flag",
      quantity: 25,
      unitPrice: 18.4,
      selections: {
        model: { name: "Sign (Square)" },
        material: { name: "CiCLO Recycled Polyester" },
        size: { name: "Medium (75 x 150 cm)" },
        configuration: { name: "Double-sided" },
        accessories: [{ name: "Ground spike", quantity: 25 }],
      },
    },
    { kind: "rtb", productName: "Telescopic Flag Pole (4 m)", skuLabel: "POLE-4M", quantity: 2, unitPrice: 36 },
    { kind: "shipping_quote", unitAmountCents: 4250 },
    {
      kind: "ship_to",
      fullName: "Acme Flags B.V.",
      street: "Ronde Tocht 11",
      zip: "1507CC",
      city: "Zaandam",
      country: "Netherlands",
    },
    { kind: "quote_meta", quoteNumber: "Q-2041" },
    // Server-computed VAT (NL 21% on the 574.50 ex-VAT subtotal). Drives the
    // Subtotal / VAT / Total breakdown + per-line "21,00%" labels.
    { kind: "vat_meta", rateBp: 2100, amountCents: 12065, note: "" },
  ],
};

async function main() {
  mkdirSync("tmp-docs", { recursive: true });

  writeFileSync("tmp-docs/1-Quote-Q-2041.pdf", await buildQuotationPdf(order));

  writeFileSync(
    "tmp-docs/2-Invoice-INV-2041-DUE.pdf",
    await buildInvoicePdf(order, {
      paymentState: {
        kind: "due",
        dueDate: "10-07-2026",
        payLink: "https://pay.betterflags.eu/inv-2041",
        iban: "NL19RABO0363148507",
      },
    }),
  );

  writeFileSync(
    "tmp-docs/3-Invoice-INV-2041-PAID.pdf",
    await buildInvoicePdf(order, {
      paymentState: { kind: "paid", paidOn: "27-06-2026", method: "iDEAL" },
    }),
  );

  // VAT variants (tax-matrix document check): reverse charge (EU business with a
  // valid VAT no.) and export (non-EU) — both 0% VAT with a note, total ex-VAT.
  const variant = (note: string): QuotationOrder => ({
    ...order,
    amount_total_cents: 57450, // ex-VAT (no VAT added on a 0% line)
    items: [
      ...(order.items as Array<{ kind?: string }>).filter(
        (i) => i.kind !== "vat_meta",
      ),
      { kind: "vat_meta", rateBp: 0, amountCents: 0, note },
    ],
  });
  writeFileSync(
    "tmp-docs/4-Invoice-REVERSE-CHARGE.pdf",
    await buildInvoicePdf(
      variant("VAT reverse-charged (Art. 196 EU VAT Directive)"),
      {
        invoiceNumber: "INV-2042",
        paymentState: {
          kind: "due",
          dueDate: "10-07-2026",
          payLink: "https://pay.betterflags.eu/inv-2042",
          iban: "NL19RABO0363148507",
        },
      },
    ),
  );
  writeFileSync(
    "tmp-docs/5-Invoice-EXPORT-DDU.pdf",
    await buildInvoicePdf(
      variant("Export 0% VAT. Import duties & taxes payable by buyer (DDU)"),
      {
        invoiceNumber: "INV-2043",
        paymentState: {
          kind: "due",
          dueDate: "10-07-2026",
          payLink: "",
          iban: "NL19RABO0363148507",
        },
      },
    ),
  );

  console.log(
    "Wrote tmp-docs/{1-Quote-Q-2041, 2-Invoice-...-DUE, 3-...-PAID, 4-...-REVERSE-CHARGE, 5-...-EXPORT-DDU}.pdf",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
