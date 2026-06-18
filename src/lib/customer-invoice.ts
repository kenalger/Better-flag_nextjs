import { sendEmail } from "./email";
import {
  renderCustomerInvoice,
  type CustomerInvoiceInput,
  type InvoiceLine,
} from "./email-templates";
import { buildCatalogSku } from "./catalog-sku";
import {
  toShape,
  toSize,
  BEACH_FLAG_WEIGHTS_GRAMS,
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

export type InvoiceSnapshotItem = RtbSnapshot | CustomSnapshot;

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
}) {
  if (!args.customerEmail) {
    console.warn(
      `[invoice] no customer email for ${args.reference} — skipping invoice send`,
    );
    return;
  }

  const lines = buildInvoiceLines(args.items);
  if (lines.length === 0) return;

  const total = args.totalCents / 100;
  const itemsSubtotal = (args.totalCents - args.shippingCents) / 100;
  const zone = (args.zone || 3) as ShippingZone;

  const shippingValue =
    args.shippingKind === "carrier"
      ? "Carrier rate — billed after order"
      : eurLocal(args.shippingCents / 100, args.currency);

  const dateIssued = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const logoUrl = `${args.siteUrl.replace(/\/$/, "")}/images/bf_flags.jpeg`;

  const input: CustomerInvoiceInput = {
    reference: args.reference,
    dateIssued,
    customerName: args.customerName ?? null,
    shipTo: args.shipTo ?? null,
    currency: args.currency,
    lines,
    itemsSubtotal,
    cartWeightLabel: formatWeight(args.totalWeightGrams) || "0 g",
    shippingLabel: `Shipping (Zone ${zone} — ${zoneLabel(zone)})`,
    shippingValue,
    total,
    logoUrl,
  };

  const { subject, html } = renderCustomerInvoice(input);
  const res = await sendEmail({
    to: args.customerEmail,
    subject,
    html,
    replyTo: "contact@betterflags.eu",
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
