import { sendEmail, type EmailAttachment } from "./email";
import {
  renderCustomerInvoice,
  type CustomerInvoiceInput,
  type InvoiceLine,
} from "./email-templates";
import { renderCustomerInvoicePdf } from "./customer-invoice-pdf";
import { buildInvoicePdf, type QuotationOrder } from "./quotation";
import type { PaymentState } from "./quotation-pdf";
import { buildCatalogSku } from "./catalog-sku";
import {
  toShape,
  toSize,
  BEACH_FLAG_WEIGHTS_GRAMS,
  resolveModule,
  MODULE_LEAD_DAYS,
} from "./pricing-modules";
import { formatWeight } from "./format-weight";
import { zoneLabel, type ShippingZone } from "./shipping-zones";

/**
 * Customer invoice / order-confirmation email — sent to the shopper after they
 * place an order (every order, RTB or custom). Shared between the Stripe
 * webhook (real payments) and the Stripe-less dev fallback in `/api/checkout`
 * so both paths render the SAME receipt. Mirrors the purple "Order Summary"
 * panel on /checkout.
 *
 * Best-effort: a send failure logs but never blocks the order being marked
 * paid. See email-templates.ts#renderCustomerInvoice.
 */

// Public URL for the white Better Flags header logo. Hosted in Supabase public
// storage (bucket `design-uploads`, path `email-assets/bf-logo-white.png`) so
// the email references a stable, publicly-reachable PNG — the only reliable way
// to show an image in Gmail/Outlook/Apple Mail. To replace: re-upload the PNG
// to that path (upsert) and the URL stays the same.
const EMAIL_LOGO_URL =
  "https://psjhorqfducctgsfhmbg.supabase.co/storage/v1/object/public/design-uploads/email-assets/bf-logo-white.png";

// Snapshot item shape as stored in `stripe_orders.items` (and built inline in
// the checkout dev fallback). Read defensively — older cart shapes may omit
// `selections.material` etc.
type RtbSnapshot = {
  kind: "rtb";
  skuName?: string;
  productName?: string;
  quantity: number;
  unitAmount: number; // cents
  currency?: string;
  imageUrl?: string | null;
};

type CustomSnapshot = {
  kind: "custom";
  flagName?: string;
  flagSlug?: string;
  quantity: number;
  unitAmount: number; // cents
  currency?: string;
  catalogSku?: string | null;
  weightGrams?: number | null;
  imageUrl?: string | null;
  selections?: {
    model?: { id?: string; name?: string } | null;
    material?: { id?: string; name?: string } | null;
    size?: { id?: string; name?: string } | null;
    configuration?: { id?: string; name?: string } | null;
    pricing?: { quantity?: number } | null;
    delivery?: { id?: string; name?: string } | null;
    accessories?: { name?: string; quantity?: number }[] | null;
    designService?: { name?: string } | null;
  };
};

// Flat "Custom costs" fee pseudo-line (spec §18). Not a product row — it is
// rendered as its own summary row, never in the line list.
type OrderFeeSnapshot = {
  kind: "order_fee";
  amountCents: number; // cents
  currency?: string;
};

export type InvoiceSnapshotItem =
  | RtbSnapshot
  | CustomSnapshot
  | OrderFeeSnapshot;

/** Catalog SKU for an invoice line — prefer the stored one, else re-derive a
 *  Beach Flag code from model + size (matches job-order.ts#lineSku). */
function customSku(item: CustomSnapshot): string | null {
  if (item.catalogSku) return item.catalogSku;
  const shape = toShape(item.selections?.model?.name);
  const size = toSize(item.selections?.size?.name);
  if (shape && size) return buildCatalogSku({ family: "beach", shape, size });
  return null;
}

/** Per-piece weight label — stored value first, else Beach Flag table. */
function customWeightLabel(item: CustomSnapshot): string | null {
  let grams = item.weightGrams ?? null;
  if (grams == null) {
    const shape = toShape(item.selections?.model?.name);
    const size = toSize(item.selections?.size?.name);
    if (shape && size) grams = BEACH_FLAG_WEIGHTS_GRAMS[shape]?.[size] ?? null;
  }
  const formatted = formatWeight(grams);
  return formatted ? `≈ ${formatted} per piece` : null;
}

function buildInvoiceLines(items: InvoiceSnapshotItem[]): InvoiceLine[] {
  const lines: InvoiceLine[] = [];
  for (const item of items) {
    // Only product rows become invoice lines. Order-level pseudo-lines
    // (order_fee, and — when a full invoice snapshot is passed — ship_to /
    // vat_meta / checkout_meta) are handled elsewhere or ignored here.
    if (item.kind !== "rtb" && item.kind !== "custom") continue;
    const qty = Math.max(1, Math.floor(item.quantity));
    const lineTotal = (item.unitAmount * qty) / 100;
    if (item.kind === "rtb") {
      lines.push({
        name: item.productName || "Flag",
        sku: null,
        details: item.skuName ? [item.skuName] : [],
        quantity: qty,
        lineTotal,
        imageUrl: item.imageUrl ?? null,
      });
      continue;
    }
    const sel = item.selections ?? {};
    const details: string[] = [];
    if (sel.model?.name) details.push(`Model: ${sel.model.name}`);
    if (sel.material?.name) details.push(`Material: ${sel.material.name}`);
    if (sel.size?.name) details.push(`Size: ${sel.size.name}`);
    if (sel.configuration?.name) details.push(`Config: ${sel.configuration.name}`);
    details.push(`Qty: ${qty}×`);
    if (sel.delivery?.name) details.push(`Delivery: ${sel.delivery.name}`);
    if (sel.accessories && sel.accessories.length > 0) {
      details.push(
        `Accessories: ${sel.accessories
          .map((a) => `${a.name ?? "Accessory"} ×${a.quantity ?? 1}`)
          .join(", ")}`,
      );
    }
    lines.push({
      name: item.flagName || "Custom Flag",
      sku: customSku(item),
      details,
      quantity: qty,
      lineTotal,
      weightEachLabel: customWeightLabel(item),
      isCustom: true,
      imageUrl: item.imageUrl ?? null,
    });
  }
  return lines;
}

/**
 * Estimated delivery date for the order, derived from the production module of
 * its custom lines (material + delivery routing → lead time). An order ships
 * when its SLOWEST line is ready, so we take the longest lead across custom
 * lines. Pure-RTB orders (no custom lines) return null — no production ETA.
 * Unresolvable module → defaults to 21 days (3 weeks), the conservative case.
 */
function estimateDeliveryDate(
  items: InvoiceSnapshotItem[],
  now: Date,
): string | null {
  let maxDays = -1;
  for (const item of items) {
    if (item.kind !== "custom") continue;
    const moduleKey = resolveModule(
      item.selections?.material?.id ?? null,
      item.selections?.delivery?.id ?? null,
    );
    const days = moduleKey ? MODULE_LEAD_DAYS[moduleKey] : 21;
    if (days > maxDays) maxDays = days;
  }
  if (maxDays < 0) return null;
  const dt = new Date(now.getTime() + maxDays * 24 * 60 * 60 * 1000);
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export async function sendCustomerInvoiceEmail(args: {
  reference: string;
  customerEmail: string | null | undefined;
  customerName?: string | null;
  shipTo?: string | null;
  items: InvoiceSnapshotItem[];
  currency: string;
  /** Grand total in cents (items + shipping). */
  totalCents: number;
  /** Shipping in cents (0 for carrier/free cells). */
  shippingCents: number;
  /** "fixed" → show the price; "carrier" → "billed after order". */
  shippingKind: "fixed" | "carrier" | "manual" | string;
  zone: ShippingZone | number;
  totalWeightGrams: number;
  siteUrl: string;
  /** Shipment tracking (spec §6) — renders a "Track shipment" block when set. */
  trackingUrl?: string | null;
  trackingCarrier?: string | null;
  /** Business orders (spec §7): when set, attach the Moneybird INVOICE PDF in
   *  this payment state INSTEAD of the purple receipt PDF. */
  invoice?: { number: string; paymentState: PaymentState } | null;
  /** Pay-by-invoice (spec §5): when set, this receipt is an UNPAID invoice —
   *  renders a "Payment due" callout (amount due, due date, pay link, IBAN) and
   *  switches the subject to the invoice wording. Absent on paid receipts. */
  invoicePayment?: CustomerInvoiceInput["invoicePayment"];
}) {
  if (!args.customerEmail) {
    console.warn(
      `[invoice] no customer email for ${args.reference} — skipping invoice send`,
    );
    return;
  }

  const lines = buildInvoiceLines(args.items);
  if (lines.length === 0) return;

  // Order-costs fee (spec §18) — an order-level summary row shown ex-VAT, split
  // out of the items subtotal so the breakdown stays internally consistent
  // (items + order costs + shipping = total). Sourced from the persisted
  // `order_fee` pseudo-line; 0 when the order has no custom lines.
  const orderFeeCents = args.items.reduce(
    (sum, i) => (i.kind === "order_fee" ? sum + (i.amountCents || 0) : sum),
    0,
  );
  const total = args.totalCents / 100;
  const itemsSubtotal =
    (args.totalCents - args.shippingCents - orderFeeCents) / 100;
  const orderFee = orderFeeCents / 100;
  const zone = (args.zone || 3) as ShippingZone;

  const shippingValue =
    args.shippingKind === "carrier"
      ? "Carrier rate — billed after order"
      : eurLocal(args.shippingCents / 100, args.currency);

  const now = new Date();
  const dateIssued = now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  // Estimated delivery from the production module (material + routing). Null on
  // pure-RTB orders. See estimateDeliveryDate().
  const estimatedDelivery = estimateDeliveryDate(args.items, now);

  // The header logo is served from a STABLE PUBLIC URL (Supabase public
  // storage) rather than `${siteUrl}/images/...` — the only image-embedding
  // method that reliably renders across Gmail/Outlook/Apple Mail (base64 data
  // URIs are stripped by Gmail; CID inline is unreliable in webmail). Decoupled
  // from NEXT_PUBLIC_SITE_URL so it works in local dev sends too. Re-upload via
  // sharp + supabase storage if the logo changes (path below).
  const logoUrl = EMAIL_LOGO_URL;

  const input: CustomerInvoiceInput = {
    reference: args.reference,
    dateIssued,
    estimatedDelivery,
    customerName: args.customerName ?? null,
    shipTo: args.shipTo ?? null,
    currency: args.currency,
    lines,
    itemsSubtotal,
    orderFee: orderFee > 0 ? orderFee : null,
    cartWeightLabel: formatWeight(args.totalWeightGrams) || "0 g",
    shippingLabel: `Shipping (Zone ${zone} — ${zoneLabel(zone)})`,
    shippingValue,
    total,
    logoUrl,
    trackingUrl: args.trackingUrl ?? null,
    trackingCarrier: args.trackingCarrier ?? null,
    invoicePayment: args.invoicePayment ?? null,
  };

  const { subject, html } = renderCustomerInvoice(input);

  // Attachment (best-effort — a failure logs but never blocks the HTML send):
  //  - Business order (spec §7) → the Moneybird INVOICE PDF in the given payment
  //    state (e.g. PAID), so it reads as a proper accounting document.
  //  - Otherwise → the purple Order Summary receipt PDF, as before.
  let attachments: EmailAttachment[] | undefined;
  try {
    if (args.invoice) {
      const order: QuotationOrder = {
        reference: args.reference,
        quoteNumber: args.invoice.number,
        items: args.items,
        currency: args.currency,
        customer_name: args.customerName ?? null,
        customer_email: args.customerEmail ?? null,
        amount_total_cents: args.totalCents,
        created_at: new Date().toISOString(),
      };
      const pdfBytes = await buildInvoicePdf(order, {
        invoiceNumber: args.invoice.number,
        paymentState: args.invoice.paymentState,
      });
      attachments = [
        {
          filename: `Invoice-${args.invoice.number}.pdf`,
          content: Buffer.from(pdfBytes).toString("base64"),
          type: "application/pdf",
        },
      ];
    } else {
      const pdfBytes = await renderCustomerInvoicePdf(input);
      attachments = [
        {
          filename: `Invoice-${args.reference}.pdf`,
          content: Buffer.from(pdfBytes).toString("base64"),
          type: "application/pdf",
        },
      ];
    }
  } catch (err) {
    console.error(
      `[invoice] PDF generation failed for ${args.reference} — sending without attachment:`,
      err,
    );
  }

  const res = await sendEmail({
    to: args.customerEmail,
    subject,
    html,
    replyTo: "contact@betterflags.eu",
    attachments,
  });
  if (!res.ok) {
    console.error(`[invoice] email failed for ${args.reference}:`, res.error);
  }
  return res;
}

function eurLocal(value: number, currency = "EUR"): string {
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}
