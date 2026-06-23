import { renderQuotationPdf, type QuotationInput, type QuotationLine } from "./quotation-pdf";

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

const VAT_LABEL = "0,00%"; // B2B shifted-tax — 0% VAT, matches the reference.
const QUOTE_COMMENTS = "Thank you for your trust!";
const QUOTE_PAYMENT_DETAILS =
  "If you have any questions call: Niek on +31638731699 or email at niek@hemptex.earth.";
const DUE_DATE_OFFSET_DAYS = 14;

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
};

export type QuotationOrder = {
  reference: string;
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
  const shipping = items.find((i) => i.kind === "shipping_quote");
  const shipTo = items.find((i) => i.kind === "ship_to");

  const currency = order.currency ?? "EUR";

  const lines: QuotationLine[] = products.map((i) => {
    const unit = Number(i.unitPrice) || 0;
    const qty = Number(i.quantity) || 0;
    return {
      quantity: qty,
      description: describeProduct(i),
      unitPrice: unit,
      lineTotal: Math.round(unit * qty * 100) / 100,
      vatLabel: VAT_LABEL,
    };
  });

  if (shipping) {
    const cents = Number(shipping.unitAmountCents) || 0;
    const country = shipTo?.country ? ` ${shipTo.country}` : "";
    lines.push({
      quantity: 1,
      description: `Shipping costs:${country}`.trim(),
      unitPrice: cents / 100,
      lineTotal: cents / 100,
      vatLabel: VAT_LABEL,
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
  const due = new Date(now.getTime() + DUE_DATE_OFFSET_DAYS * 24 * 60 * 60 * 1000);

  return {
    reference: order.reference,
    quoteDate: fmtDate(now),
    dueDate: fmtDate(due),
    subtitle: (order.customer_name || "").toUpperCase() || null,
    to: { name: toName, lines: toLines },
    lines,
    total: totalCents / 100,
    currency,
    comments: QUOTE_COMMENTS,
    paymentDetails: QUOTE_PAYMENT_DETAILS,
  };
}

/** Render the Quotation PDF bytes for an order. */
export async function buildQuotationPdf(order: QuotationOrder): Promise<Uint8Array> {
  return renderQuotationPdf(buildQuotationInput(order));
}
