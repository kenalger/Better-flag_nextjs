import {
  renderQuotationPdf,
  type QuotationInput,
  type QuotationLine,
  type PaymentState,
} from "./quotation-pdf";
import { vatLabelFromBp } from "./tax-resolver";

/**
 * Build the customer Quotation PDF from a stripe_orders row. The data is taken
 * entirely FROM THE CUSTOMER ORDER — the line items, quantities, prices, the
 * manual shipping line, the grand total, and the ship-to address the customer
 * entered at checkout (persisted as a `ship_to` pseudo-line in items by
 * /api/checkout/request-quote). Nothing is hardcoded except the constant FROM /
 * footer / contact details, which match the owner's reference quotation.
 *
 * See quotation-pdf.ts (renderer) and skills/jobOrderEmail.md.
 */

const VAT_LABEL = "0,00%"; // No VAT charged on quotations (matches the concept).
// Owner: leave the COMMENTS + PAYMENT DETAILS boxes empty (blank panels).
const QUOTE_COMMENTS = "";
const QUOTE_PAYMENT_DETAILS = "";

export type ShipToLine = {
  kind: "ship_to";
  fullName?: string | null;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  country?: string | null;
};

type OrderItem = {
  kind?: string;
  // product lines
  productName?: string;
  flagName?: string;
  skuLabel?: string;
  quantity?: number;
  unitPrice?: number;
  selections?: {
    model?: { name?: string };
    material?: { name?: string };
    size?: { name?: string };
    configuration?: { name?: string };
    accessories?: { name?: string; quantity?: number }[];
  };
  // shipping pseudo-line
  unitAmountCents?: number;
  // ship_to pseudo-line
  fullName?: string | null;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  country?: string | null;
  // quote_meta pseudo-line
  quoteNumber?: string | null;
  // vat_meta pseudo-line (step 1.6) — server-computed VAT for the order.
  rateBp?: number;
  amountCents?: number;
  note?: string;
};

export type QuotationOrder = {
  reference: string;
  /** Sequential quote number shown in the NUMBER cell, e.g. "2026-0007".
   *  Falls back to a `quote_meta` pseudo-line in `items`, then the reference. */
  quoteNumber?: string | null;
  items: unknown;
  currency?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  amount_total_cents?: number | null;
  created_at?: string | null;
};

/** A product line is an actual sellable line (not a shipping/address pseudo-line). */
function isProductLine(i: OrderItem): boolean {
  return i.kind === "rtb" || i.kind === "custom";
}

function fmtDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

/** Build the description block for a product line: bold title + spec lines. */
function describeProduct(i: OrderItem): string {
  if (i.kind === "custom") {
    const specs: string[] = [];
    const s = i.selections ?? {};
    if (s.model?.name) specs.push(`Model: ${s.model.name}`);
    if (s.material?.name) specs.push(`Material: ${s.material.name}`);
    if (s.size?.name) specs.push(`Size: ${s.size.name}`);
    if (s.configuration?.name) specs.push(`Configuration: ${s.configuration.name}`);
    const acc = (s.accessories ?? [])
      .filter((a) => a?.name)
      .map((a) => `${a.name}${a.quantity ? ` ×${a.quantity}` : ""}`);
    if (acc.length) specs.push(`Accessories: ${acc.join(", ")}`);
    specs.push(`Total: ${Number(i.quantity) || 0}`);
    return [i.flagName ?? "Custom flag", ...specs].join("\n");
  }
  const title = i.productName ?? "Item";
  const sub = i.skuLabel ? `${i.skuLabel}` : "";
  const total = `Total: ${Number(i.quantity) || 0}`;
  return [title, sub, total].filter(Boolean).join("\n");
}

export function buildQuotationInput(order: QuotationOrder): QuotationInput {
  const items: OrderItem[] = Array.isArray(order.items)
    ? (order.items as OrderItem[])
    : [];
  const products = items.filter(isProductLine);
  const orderFee = items.find((i) => i.kind === "order_fee");
  const shipping = items.find((i) => i.kind === "shipping_quote");
  const shipTo = items.find((i) => i.kind === "ship_to");
  const quoteMeta = items.find((i) => i.kind === "quote_meta");
  // NUMBER cell: prefer the explicit field, then a persisted quote_meta line,
  // then fall back to the raw order reference so older orders still render.
  const quoteNumber =
    order.quoteNumber || quoteMeta?.quoteNumber || order.reference;

  const currency = order.currency ?? "EUR";

  // VAT context (step 1.6/3.3): the server persists a `vat_meta` pseudo-line on
  // orders that went through the VAT-enabled checkout. When present, every line
  // shows the charged rate and the totals area breaks out Subtotal / VAT / Total
  // (incl. the reverse-charge / export note). Absent → "0,00%" + ex-VAT total,
  // exactly as before (e.g. request-quote orders, or VAT disabled).
  const vatMeta = items.find((i) => i.kind === "vat_meta");
  const vatLabelForLines = vatMeta
    ? vatLabelFromBp(vatMeta.rateBp ?? 0)
    : VAT_LABEL;

  const lines: QuotationLine[] = products.map((i) => {
    const unit = Number(i.unitPrice) || 0;
    const qty = Number(i.quantity) || 0;
    return {
      quantity: qty,
      description: describeProduct(i),
      unitPrice: unit,
      lineTotal: Math.round(unit * qty * 100) / 100,
      vatLabel: vatLabelForLines,
    };
  });

  // Order-costs fee (spec §18) — a flat, order-level handling charge shown as
  // its own itemised line (ex-VAT, same VAT label as goods). Its amount is
  // already inside amount_total_cents, so listing it keeps lines ↔ total
  // consistent.
  if (orderFee) {
    const cents = Number(orderFee.amountCents) || 0;
    if (cents > 0) {
      lines.push({
        quantity: 1,
        description: "Custom costs",
        unitPrice: cents / 100,
        lineTotal: cents / 100,
        vatLabel: vatLabelForLines,
      });
    }
  }

  if (shipping) {
    const cents = Number(shipping.unitAmountCents) || 0;
    const country = shipTo?.country ? ` ${shipTo.country}` : "";
    lines.push({
      quantity: 1,
      description: `Shipping costs:${country}`.trim(),
      unitPrice: cents / 100,
      lineTotal: cents / 100,
      vatLabel: vatLabelForLines,
    });
  }

  // Grand total: trust the order's amount_total_cents (set by the admin step);
  // fall back to summing the lines.
  const totalCents =
    typeof order.amount_total_cents === "number" && order.amount_total_cents > 0
      ? order.amount_total_cents
      : Math.round(lines.reduce((n, l) => n + l.lineTotal, 0) * 100);

  // TO block — name + the persisted ship-to address.
  const toName = shipTo?.fullName || order.customer_name || "Customer";
  const toLines = [
    shipTo?.street,
    [shipTo?.zip, shipTo?.city].filter(Boolean).join(" "),
    shipTo?.state,
    shipTo?.country,
    order.customer_email,
  ]
    .map((v) => (v ?? "").toString().trim())
    .filter(Boolean);

  const now = order.created_at ? new Date(order.created_at) : new Date();

  return {
    quoteNumber,
    quoteDate: fmtDate(now),
    subtitle: toName ? toName.toUpperCase() : null, // customer name under "QUOTATION"
    to: { name: toName, lines: toLines },
    lines,
    total: totalCents / 100,
    currency,
    comments: QUOTE_COMMENTS,
    paymentDetails: QUOTE_PAYMENT_DETAILS,
    vat: vatMeta
      ? {
          rateBp: vatMeta.rateBp ?? 0,
          amountCents: vatMeta.amountCents ?? 0,
          note: vatMeta.note ?? "",
        }
      : null,
  };
}

/** Render the Quotation PDF bytes for an order. */
export async function buildQuotationPdf(order: QuotationOrder): Promise<Uint8Array> {
  return renderQuotationPdf(buildQuotationInput(order));
}

/**
 * Display-only conversion of a quote number to its invoice number — the same
 * numeric core, prefix swapped (spec §6: Q-2041 → INV-2041).
 *
 * ⚠️ D3 (numbering legality): NL tax law generally wants invoice numbers to be
 * sequential + gapless. This helper only changes the *displayed* string; it does
 * NOT manage a ledger or guarantee gapless sequencing. The authoritative invoice
 * number must come from whatever numbering policy the owner/accountant locks —
 * pass it explicitly via `buildInvoiceInput({ invoiceNumber })` once decided.
 */
export function toInvoiceNumber(quoteNumber: string): string {
  if (/^Q-/i.test(quoteNumber)) return quoteNumber.replace(/^Q-/i, "INV-");
  return `INV-${quoteNumber}`;
}

/**
 * Build the INVOICE variant of the document — identical to the quote (same
 * lines/prices/VAT/layout) but titled INVOICE, with an invoice number and a
 * payment-status block (spec §6/§7). VAT lines are unchanged here: real VAT
 * arrives with the tax resolver (D9); this builder does not fabricate it.
 */
export function buildInvoiceInput(
  order: QuotationOrder,
  opts: { invoiceNumber?: string; paymentState?: PaymentState } = {},
): QuotationInput {
  const base = buildQuotationInput(order);
  return {
    ...base,
    docType: "invoice",
    quoteNumber: opts.invoiceNumber ?? toInvoiceNumber(base.quoteNumber),
    paymentState: opts.paymentState ?? { kind: "proposal" },
  };
}

/** Render the Invoice PDF bytes for an order (same design as the quote). */
export async function buildInvoicePdf(
  order: QuotationOrder,
  opts: { invoiceNumber?: string; paymentState?: PaymentState } = {},
): Promise<Uint8Array> {
  return renderQuotationPdf(buildInvoiceInput(order, opts));
}
