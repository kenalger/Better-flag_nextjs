import { sendEmail, emailShell, escapeHtml } from "./email";
import type { EmailAttachment } from "./email";
import type { JobOrderInput, JobOrderLine } from "./email-templates";
import { renderJobOrderPdf } from "./job-order-pdf";
import { buildCatalogSku } from "./catalog-sku";
import { toShape, toSize } from "./pricing-modules";
import {
  resolveRoute,
  routeRecipient,
  type RouteConfig,
} from "./fulfillment-routes";

/**
 * Job Order builder + sender — shared between the Stripe webhook (real
 * payments) and the Stripe-less dev fallback in `/api/checkout` (so the owner
 * can test the production email without a Stripe key). Keeping this here means
 * both paths render the SAME email; the only difference is the trigger.
 *
 * See skills/jobOrderEmail.md.
 */

// The production email recipient is route-driven — resolved per order from the
// fulfillment route (see fulfillment-routes.ts / `routeRecipient`). Each route
// has its own env key (HEMPTEX_NL_EMAIL / INTERVLAG_ORDER_EMAIL /
// CICLO_CN_EMAIL), falling back to the optional catch-all PRODUCTION_EMAIL.
// There is NO hardcoded default address — if a route has no email configured,
// the Job Order send is SKIPPED (logged), never sent to a stale inbox.

// Fallback Ship-To block — used ONLY when a Job Order is built without the
// customer's checkout details (e.g. a legacy caller). Real orders pass the
// shopper's shipping + contact info from checkout via `JobOrderCustomer`, so
// the production team ships to the actual destination, not this placeholder.
const SHIP_TO = {
  name: "Production Partner",
  company: "Better Flags",
  address: "Dokkum, NL",
  phone: "+31 85 2033 509",
  email: "niek@betterflags.eu",
};

/**
 * The shopper's shipping + contact info, sourced from the `/checkout` form
 * (dev fallback) or the Stripe session (`collected_information.shipping_details`
 * + `customer_details`, prod webhook). All fields optional — older/partial
 * data still produces a Job Order. `address` is a single comma-joined line; the
 * PDF wraps it to the column width.
 */
export type JobOrderCustomer = {
  name?: string | null;
  company?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
};

/**
 * Build the Job Order Ship-To block from the customer's checkout info. Falls
 * back to the production-partner placeholder only when neither a name nor an
 * address is known, so we never email production an empty destination.
 */
function buildShipTo(
  customer?: JobOrderCustomer | null,
): JobOrderInput["shipTo"] {
  const name = customer?.name?.trim();
  const address = customer?.address?.trim();
  if (!name && !address) return SHIP_TO;
  return {
    name: name || "—",
    company: customer?.company?.trim() || "",
    address: address || "",
    phone: customer?.phone?.trim() || "",
    email: customer?.email?.trim() || "",
  };
}

export type StoredCustomItem = {
  kind: "custom";
  flagSlug: string;
  flagName: string;
  quantity: number;
  unitAmount: number;
  currency: string;
  selections: {
    model: { id: string; name: string } | null;
    size: { id: string; name: string } | null;
    pricing: { id: string; name: string; quantity?: number } | null;
    configuration: { id: string; name: string } | null;
    accessories: { id: string; name: string; quantity?: number }[];
    delivery: { id: string; name: string };
    designService: { id: string; name: string; price?: number } | null;
  };
  totals: {
    subtotal: number;
    deliveryPrice: number;
    designPrice: number;
    total: number;
  };
  design: { url: string; name: string } | null;
};

export function isCustomItem(item: unknown): item is StoredCustomItem {
  return (
    !!item &&
    typeof item === "object" &&
    (item as { kind?: string }).kind === "custom"
  );
}

/**
 * Resolve the fulfillment route (R1/R4/R5) for a custom-flag line. Delegates to
 * `resolveRoute()` (fulfillment-routes.ts) off the material + delivery ids the
 * cart stored — the same inputs `resolveModule()` uses for pricing, so pricing
 * and fulfillment can never disagree on which partner makes the flag.
 *
 * Falls back to R5 (China / default) when the selections don't resolve — we'd
 * rather email production a default-route dispatch than skip it entirely.
 */
function resolveRouteForItem(item: StoredCustomItem): RouteConfig {
  const material =
    (item.selections as { material?: { id?: string } | null }).material?.id ??
    null;
  const deliveryId = item.selections.delivery?.id ?? null;
  return resolveRoute({ material, deliveryId });
}

function targetDeliveryFromRoute(route: string, now: Date): string {
  const days = route.startsWith("MODULE 2") ? 7 : 21;
  const dt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Beach Flag + CiCLO® material + Feather model carry a black band on the
 * sleeve — a production spec that must appear on the Job Order so the
 * manufacturer knows to add it. Owner-confirmed 2026-06-17.
 *
 * Material isn't in the StoredCustomItem type (older cart shapes omit it) so
 * we read it defensively; the Feather/Beach signal is taken from the model
 * name and the catalog SKU (BEACH-EXP-FE-*), whichever is present.
 */
function requiresBlackBand(item: StoredCustomItem): boolean {
  const material =
    (item.selections as { material?: { id?: string; name?: string } | null })
      .material ?? null;
  const isCiclo =
    (material?.id ?? "").toLowerCase() === "ciclo" ||
    (material?.name ?? "").toLowerCase().includes("ciclo");
  const sku = ((item as { catalogSku?: string }).catalogSku ?? "").toUpperCase();
  const isFeather =
    (item.selections.model?.name ?? "").toLowerCase().includes("feather") ||
    sku.includes("-FE-");
  const isBeach =
    sku.startsWith("BEACH") ||
    (item.flagName ?? "").toLowerCase().includes("beach") ||
    ((item as { flagSlug?: string }).flagSlug ?? "")
      .toLowerCase()
      .includes("beach");
  return isCiclo && isFeather && isBeach;
}

/**
 * Catalog SKU for a Job Order line. Prefers the SKU stored on the cart item,
 * but older/partial cart entries don't carry one — so we re-derive it from the
 * model + size selections the same way the cart does (Beach Flags only:
 * BEACH-EXP-{FE|SQ}-{S|M|L}). Returns "—" when shape/size can't be resolved.
 */
function lineSku(item: StoredCustomItem): string {
  const stored = (item as { catalogSku?: string }).catalogSku;
  if (stored) return stored;
  const shape = toShape(item.selections.model?.name);
  const size = toSize(item.selections.size?.name);
  if (shape && size) return buildCatalogSku({ family: "beach", shape, size });
  return "—";
}

function finishingDescription(item: StoredCustomItem): string {
  const parts: string[] = [];
  const config = item.selections.configuration?.name;
  // Tagged as "Finishing" (not "Config") so the Job Order matches the
  // reference V3 PDF and reads consistently in its own Finishing column.
  if (config) parts.push(`Finishing: ${config}`);
  if (requiresBlackBand(item)) parts.push("Black band");
  if (item.selections.accessories.length > 0) {
    parts.push(
      `Accessories: ${item.selections.accessories
        .map((a) => `${a.name} ×${a.quantity ?? 1}`)
        .join(", ")}`,
    );
  }
  return parts.join(" · ");
}

/**
 * A pre-built Intervlag XML file to attach to the R4 production email. The
 * webhook builds these (via `buildIntervlagXml`) and threads them through so
 * this module doesn't duplicate the builder. `ref` is the per-line Intervlag
 * reference — it names the attachment `Intervlag-<ref>.xml`.
 */
export type IntervlagXmlAttachment = {
  ref: string;
  xml: string;
};

/**
 * Send one Job Order email per paid order, covering every custom line.
 * Failure to send is logged but does not throw — production email is a
 * notification, not a blocker for the order being marked paid.
 *
 * The recipient and route-specific production notes are resolved from the
 * order's fulfillment route (R1 Hemptex NL / R4 Intervlag / R5 CiCLO China).
 * For R4, the caller passes the pre-built Intervlag XML file(s) via
 * `xmlAttachments` and they ride along as `application/xml` attachments.
 */
export async function sendJobOrderEmail(
  reference: string,
  customItems: StoredCustomItem[],
  customer?: JobOrderCustomer | null,
  xmlAttachments?: IntervlagXmlAttachment[],
) {
  // Job Orders are for CUSTOM FLAGS ONLY — ready-to-buy accessories/products
  // are fulfilled from stock and never go to production. Defensively re-filter
  // here (callers already gate on this) so a future caller that passes mixed
  // items can't slip an RTB line into a production assignment. No custom
  // lines → no Job Order email at all.
  const customs = customItems.filter(isCustomItem);
  if (customs.length === 0) return;

  const now = new Date();
  // All lines in a single order share a production route. Resolve from the
  // first line; a mixed-route cart is unusual and follows the dominant route.
  const routeConfig = resolveRouteForItem(customs[0]);
  const route = routeConfig.label;

  // Recipient is the route's env address (falling back to PRODUCTION_EMAIL).
  // There is NO hardcoded fallback address anymore — if the route has no email
  // configured, skip the send and log loudly rather than emailing a stale
  // inbox. Still best-effort: this never throws / never blocks fulfilment.
  const recipient = routeRecipient(routeConfig);
  if (!recipient) {
    console.error(
      `[job-order] no production email configured for route ${routeConfig.route} ` +
        `(set ${routeConfig.recipientEnvKey} or PRODUCTION_EMAIL) — skipping Job Order email for ${reference}.`,
    );
    return;
  }

  const lines: JobOrderLine[] = customs.map((c) => ({
    sku: lineSku(c),
    flagName: `${c.flagName}${c.selections.model?.name ? ` (${c.selections.model.name})` : ""}`,
    finishing: finishingDescription(c) || "Standard finishing.",
    dimensions: c.selections.size?.name ?? "—",
    quantity: c.selections.pricing?.quantity ?? c.quantity,
    designUrl: c.design?.url ?? null,
    designFilename: c.design?.name ?? null,
  }));

  const dateIssued = now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const input: JobOrderInput = {
    poNumber: reference,
    dateIssued,
    targetDelivery: targetDeliveryFromRoute(route, now),
    productionRoute: route,
    shippingTerms: "DDU (Duty Unpaid)",
    shipTo: buildShipTo(customer),
    lines,
    notes: [
      // Route-specific production notes (Hemptex material constraint, CiCLO
      // China mirror-print, etc.) come first from the route config; CiCLO
      // routes with no route-specific material note fall back to the generic
      // biodegradable-polyester line.
      ...(routeConfig.notes.length > 0
        ? routeConfig.notes
        : ["Material Constraints: Use specified CiCLO® biodegradable polyester per route."]),
      "Finishing Rules: Follow per-line finishing notes exactly. Flag any deviation back to operations.",
      `Packaging: Label all boxes clearly with Order: ${reference}.`,
    ],
  };

  // The full Job Order now ships as an attached PDF; the email body is a short
  // cover note so production sees the key facts at a glance and opens the PDF
  // for the printable detail. PDF generation failure must NOT block the email —
  // fall back to no attachment so production at least gets the notice.
  const totalQty = lines.reduce((s, l) => s + l.quantity, 0);
  const coverBody = `
    <h2 style="margin:0 0 6px;font-size:20px;">New Job Order — ${escapeHtml(input.poNumber)}</h2>
    <p style="margin:0 0 18px;color:#5b504a;font-size:13px;">
      A production assignment is attached as a PDF. Key facts below; full line
      items, finishing, and production notes are in the attachment.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:18px;">
      <tr><td style="padding:4px 14px 4px 0;color:#5b504a;font-size:12px;width:140px;">Production Route</td>
          <td style="padding:4px 0;font-size:13px;"><strong>${escapeHtml(input.productionRoute)}</strong></td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:#5b504a;font-size:12px;">Target Delivery</td>
          <td style="padding:4px 0;font-size:13px;">${escapeHtml(input.targetDelivery)}</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:#5b504a;font-size:12px;">Line Items</td>
          <td style="padding:4px 0;font-size:13px;">${lines.length} line(s) · ${totalQty} unit(s) total</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:#5b504a;font-size:12px;">Shipping Terms</td>
          <td style="padding:4px 0;font-size:13px;">${escapeHtml(input.shippingTerms)}</td></tr>
    </table>
    <p style="margin:0;color:#7a4a00;font-size:12px;background:#FFF4E5;border:1px solid #F6C97A;border-radius:8px;padding:10px 12px;">
      📎 Open the attached <strong>JobOrder-${escapeHtml(input.poNumber)}.pdf</strong> for the full printable assignment.
    </p>
  `;

  const attachments: EmailAttachment[] = [];
  try {
    const pdfBytes = await renderJobOrderPdf(input);
    attachments.push({
      filename: `JobOrder-${input.poNumber}.pdf`,
      content: Buffer.from(pdfBytes).toString("base64"),
      type: "application/pdf",
    });
  } catch (err) {
    console.error(
      `[job-order] PDF generation failed for ${reference} — sending without attachment:`,
      err,
    );
  }

  // R4 (Intervlag) also carries the order XML as an attached file, one per
  // dispatched line. R1/R5 never attach XML (attachXml === false) — even if a
  // caller passed some, the route gate keeps them off non-R4 emails.
  if (routeConfig.attachXml && xmlAttachments?.length) {
    for (const x of xmlAttachments) {
      attachments.push({
        filename: `Intervlag-${x.ref}.xml`,
        content: Buffer.from(x.xml, "utf8").toString("base64"),
        type: "application/xml",
      });
    }
  }

  const res = await sendEmail({
    to: recipient,
    subject: `Job Order ${input.poNumber} — ${input.productionRoute}`,
    html: emailShell({
      title: `Job Order ${input.poNumber}`,
      bodyHtml: coverBody,
    }),
    replyTo: "contact@betterflags.eu",
    attachments,
  });
  if (!res.ok) {
    console.error(`[job-order] email failed for ${reference}:`, res.error);
  }
  return res;
}
