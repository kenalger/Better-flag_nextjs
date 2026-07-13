/**
 * Email body templates for transactional sends. Each `renderXxx()` function
 * returns a complete HTML document (wrapped in `emailShell`) safe to pass
 * straight into `sendEmail({...html})`.
 *
 * Reference layouts:
 * - Job Order:        Better_Flags_Job_Order_V3.pdf
 * - Quotation/Pay:    quotationform bf.pdf
 *
 * Both PDFs live in the owner's `Downloads\betterflags\` folder. We render
 * HTML that mirrors the field set, not a pixel match.
 */

import { EMAIL_PALETTE, emailShell, escapeHtml } from "./email";

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type JobOrderLine = {
  sku: string;          // catalog SKU chip (e.g. BEACH-EXP-SQ-S)
  flagName: string;     // "Beach Flags (Square)"
  finishing: string;    // assembled human description of finishing/config
  dimensions: string;   // "75 x 150 cm"
  quantity: number;
  designUrl: string | null;
  designFilename: string | null;
};

export type JobOrderInput = {
  poNumber: string;     // reused from stripe_orders.reference
  dateIssued: string;   // already-formatted human string
  targetDelivery: string; // already-formatted human string
  productionRoute: string;// "MODULE 1: CHINA (CiCLO®)" etc.
  shippingTerms: string;  // "DDU (Duty Unpaid)"
  shipTo: { name: string; company: string; address: string; phone: string; email: string };
  lines: JobOrderLine[];
  notes: string[];      // bullet list — material constraints, finishing rules, packaging
};

export type QuoteRequestInput = {
  reference: string;
  customerName: string;
  customerEmail: string;
  country: string;
  weightGrams: number;
  itemsLines: string[]; // human-readable, one per cart line
  adminUrl: string;     // link to the admin set-quote page
};

export type QuoteReadyInput = {
  reference: string;
  customerName: string;
  totalEur: number;
};

export type QuotationCopyInput = {
  reference: string;
  customerName: string;
  customerEmail: string;
  totalEur: number;
};

// One rendered line in the customer invoice (mirrors a cart row).
export type InvoiceLine = {
  name: string;              // "Beach Flags" / RTB product name
  sku?: string | null;       // catalog SKU chip (e.g. BEACH-EXP-SQ-S)
  details: string[];         // "Model: Sign (Square)", "Qty: 5×", …
  quantity: number;
  lineTotal: number;         // euros (unit × qty)
  weightEachLabel?: string | null; // "≈ 200 g per piece"
  isCustom?: boolean;        // show a "CUSTOM" badge (configurator orders)
  imageUrl?: string | null;  // absolute URL to the product thumbnail
};

export type CustomerInvoiceInput = {
  reference: string;
  dateIssued: string;        // already-formatted human string
  estimatedDelivery?: string | null; // formatted ETA from production module; null on pure-RTB
  customerName?: string | null;
  shipTo?: string | null;    // multi-line address block (\n separated)
  currency: string;
  lines: InvoiceLine[];
  itemsSubtotal: number;     // euros
  orderFee?: number | null;  // euros — flat "Custom costs" fee (§18); null/0 when no custom lines
  cartWeightLabel: string;   // "1 kg" / "0 g"
  shippingLabel: string;     // "Shipping (Zone 2 — EU)"
  shippingValue: string;     // "€10.00" / "Carrier rate — billed after order"
  total: number;             // euros (grand total)
  logoUrl: string;           // absolute URL to the white Better Flags logo
  trackingUrl?: string | null;     // shipment tracking link (rendered only when present)
  trackingCarrier?: string | null; // e.g. "PostNL", "DHL" — shown beside the track button
  // Pay-by-invoice (spec §5): when set, this receipt is an UNPAID invoice — render
  // a "Payment due" callout (amount due, 14-day due date, Pay-online button, IBAN)
  // and switch the subject to the invoice wording. Absent/null on paid receipts.
  invoicePayment?: {
    invoiceNumber: string;
    amountDue: number;        // euros
    dueDateLabel: string;     // dd-mm-yyyy (14 days)
    payLink?: string | null;  // Stripe Payment Link URL
    iban: string;
  } | null;
};

// ---------------------------------------------------------------------------
// Job Order — sent to the route's production partner (see fulfillment-routes.ts)
// ---------------------------------------------------------------------------

export function renderJobOrder(input: JobOrderInput): { subject: string; html: string } {
  const fmtCell = (s: string) =>
    `<td style="padding:10px 12px;border-bottom:1px solid ${EMAIL_PALETTE.rule};vertical-align:top;font-size:13px;">${s}</td>`;
  const lineRows = input.lines
    .map(
      (l) => `
        <tr>
          ${fmtCell(`<strong>${escapeHtml(l.sku)}</strong>`)}
          ${fmtCell(
            `<div style="font-weight:600;">${escapeHtml(l.flagName)}</div>
             <div style="color:${EMAIL_PALETTE.muted};margin-top:4px;">${escapeHtml(l.finishing)}</div>`,
          )}
          ${fmtCell(escapeHtml(l.dimensions))}
          ${fmtCell(`×${l.quantity}`)}
          ${fmtCell(
            l.designUrl
              ? `<a href="${escapeHtml(l.designUrl)}" style="color:${EMAIL_PALETTE.accent};">${escapeHtml(l.designFilename ?? "View file")}</a>`
              : `<span style="color:${EMAIL_PALETTE.muted};">no file attached</span>`,
          )}
        </tr>`,
    )
    .join("");

  const detailsRow = (k: string, v: string) => `
    <tr>
      <td style="padding:4px 10px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;width:130px;">${escapeHtml(k)}</td>
      <td style="padding:4px 0;font-size:13px;color:${EMAIL_PALETTE.ink};">${escapeHtml(v)}</td>
    </tr>`;

  const body = `
    <h2 style="margin:0 0 6px;font-size:22px;color:${EMAIL_PALETTE.ink};">JOB ORDER</h2>
    <p style="margin:0 0 20px;color:${EMAIL_PALETTE.muted};font-size:13px;">Production assignment — Better Flags.</p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
      <tr><td style="vertical-align:top;width:50%;padding-right:10px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;border-bottom:1px solid ${EMAIL_PALETTE.rule};padding-bottom:6px;">Production Details</div>
        <table role="presentation" cellspacing="0" cellpadding="0">
          ${detailsRow("PO Number", input.poNumber)}
          ${detailsRow("Date Issued", input.dateIssued)}
          ${detailsRow("Target Delivery", input.targetDelivery)}
          ${detailsRow("Production Route", input.productionRoute)}
          ${detailsRow("Shipping Terms", input.shippingTerms)}
        </table>
      </td><td style="vertical-align:top;width:50%;padding-left:10px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;border-bottom:1px solid ${EMAIL_PALETTE.rule};padding-bottom:6px;">Shipping &amp; Contact Info</div>
        <table role="presentation" cellspacing="0" cellpadding="0">
          ${detailsRow("Ship To", input.shipTo.name)}
          ${detailsRow("Company", input.shipTo.company)}
          ${detailsRow("Address", input.shipTo.address)}
          ${detailsRow("Contact Number", input.shipTo.phone)}
          ${detailsRow("Email", input.shipTo.email)}
        </table>
      </td></tr>
    </table>

    <div style="font-weight:700;font-size:13px;margin-bottom:8px;border-bottom:1px solid ${EMAIL_PALETTE.rule};padding-bottom:6px;">Line Items</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:20px;">
      <thead>
        <tr style="background:#2c3a52;color:#fff;">
          <th style="text-align:left;padding:8px 12px;font-size:12px;">SKU</th>
          <th style="text-align:left;padding:8px 12px;font-size:12px;">Description &amp; Finishing</th>
          <th style="text-align:left;padding:8px 12px;font-size:12px;">Dimensions</th>
          <th style="text-align:left;padding:8px 12px;font-size:12px;">QTY</th>
          <th style="text-align:left;padding:8px 12px;font-size:12px;">Print File</th>
        </tr>
      </thead>
      <tbody>${lineRows}</tbody>
    </table>

    ${
      input.notes.length === 0
        ? ""
        : `
    <div style="background:${EMAIL_PALETTE.warningBg};border:1px solid ${EMAIL_PALETTE.warningBorder};border-left-width:4px;border-radius:8px;padding:14px 16px;color:${EMAIL_PALETTE.warning};">
      <div style="font-weight:700;margin-bottom:6px;font-size:13px;">Important Production Notes</div>
      <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.55;">
        ${input.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}
      </ul>
    </div>`
    }
    <p style="margin:24px 0 0;color:${EMAIL_PALETTE.muted};font-size:11px;">
      Job Order Generated by Better Flags System · ${escapeHtml(input.dateIssued)}
    </p>
  `;

  return {
    subject: `Job Order ${input.poNumber} — ${input.productionRoute}`,
    html: emailShell({ title: `Job Order ${input.poNumber}`, bodyHtml: body }),
  };
}

// ---------------------------------------------------------------------------
// Quotation Request — business/owner notice (with the Quotation PDF attached)
// that a customer requested a quote. This is the email the business owner
// receives at request time; the full quotation is the attached PDF.
// ---------------------------------------------------------------------------

export function renderQuotationRequest(input: {
  reference: string;
  customerName: string;
  customerEmail: string;
  country: string;
  weightGrams: number;
}): { subject: string; html: string } {
  const body = `
    <h2 style="margin:0 0 6px;font-size:20px;">New quotation request</h2>
    <p style="margin:0 0 20px;color:${EMAIL_PALETTE.muted};font-size:13px;line-height:1.55;">
      A customer requested a quote (Zone 3 + cart over 2&nbsp;kg). The full
      quotation is attached as a PDF
      (<strong>Quotation-${escapeHtml(input.reference)}.pdf</strong>).
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0">
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;width:130px;">Reference</td>
          <td style="padding:4px 0;font-family:ui-monospace,Menlo,monospace;font-size:13px;">${escapeHtml(input.reference)}</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Customer</td>
          <td style="padding:4px 0;font-size:13px;">${escapeHtml(input.customerName)} · ${escapeHtml(input.customerEmail)}</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Destination</td>
          <td style="padding:4px 0;font-size:13px;">${escapeHtml(input.country)} (Zone 3)</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Total weight</td>
          <td style="padding:4px 0;font-size:13px;">${(input.weightGrams / 1000).toFixed(2)} kg</td></tr>
    </table>
  `;
  return {
    subject: `New quotation request — ${input.reference}`,
    html: emailShell({ title: "New quotation request", bodyHtml: body }),
  };
}

// ---------------------------------------------------------------------------
// Quote Request — (legacy) admin notice that a customer hit Cart Interceptor.
// Superseded by renderQuotationRequest (which attaches the PDF). Kept exported.
// ---------------------------------------------------------------------------

export function renderQuoteRequest(input: QuoteRequestInput): {
  subject: string;
  html: string;
} {
  const body = `
    <h2 style="margin:0 0 6px;font-size:20px;">Shipping quote requested</h2>
    <p style="margin:0 0 20px;color:${EMAIL_PALETTE.muted};font-size:13px;">A customer landed in the Cart Interceptor flow (Zone 3 + cart over 2&nbsp;kg). They cannot pay until a carrier rate is set.</p>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;width:130px;">Reference</td>
          <td style="padding:4px 0;font-family:ui-monospace,Menlo,monospace;font-size:13px;">${escapeHtml(input.reference)}</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Customer</td>
          <td style="padding:4px 0;font-size:13px;">${escapeHtml(input.customerName)} · ${escapeHtml(input.customerEmail)}</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Destination</td>
          <td style="padding:4px 0;font-size:13px;">${escapeHtml(input.country)} (Zone 3)</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Total weight</td>
          <td style="padding:4px 0;font-size:13px;">${(input.weightGrams / 1000).toFixed(2)} kg</td></tr>
    </table>

    <div style="font-weight:700;font-size:13px;margin-bottom:6px;">Cart contents</div>
    <ul style="margin:0 0 24px;padding-left:18px;font-size:13px;line-height:1.55;color:${EMAIL_PALETTE.ink};">
      ${input.itemsLines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}
    </ul>

    <a href="${escapeHtml(input.adminUrl)}"
       style="display:inline-block;padding:12px 18px;background:${EMAIL_PALETTE.accent};color:#fff;border-radius:8px;font-weight:700;font-size:14px;text-decoration:none;">
      Enter shipping cost
    </a>
  `;
  return {
    subject: `Quote requested — ${input.reference}`,
    html: emailShell({ title: "Quote requested", bodyHtml: body }),
  };
}

// ---------------------------------------------------------------------------
// Quote Ready — customer confirmation that the quotation is prepared. The full
// quotation breakdown lives in the attached Quotation-<ref>.pdf; this email is
// a simple success notice (no on-site review / Pay Now link — payment is
// arranged separately by the team).
// ---------------------------------------------------------------------------

export function renderQuoteReady(input: QuoteReadyInput): {
  subject: string;
  html: string;
} {
  const body = `
    <h2 style="margin:0 0 6px;font-size:20px;">Your quotation is ready 🎉</h2>
    <p style="margin:0 0 16px;color:${EMAIL_PALETTE.muted};font-size:14px;line-height:1.6;">
      ${escapeHtml(input.customerName ? `Hi ${input.customerName},` : "Hi,")}
      good news — your shipping quote request was successful. We've prepared your
      full quotation, attached to this email as a PDF
      (<strong>Quotation-${escapeHtml(input.reference)}.pdf</strong>).
    </p>

    <div style="background:#F6F4FB;border:1px solid #ECE9F8;border-radius:12px;padding:16px 18px;margin-bottom:18px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td style="padding:3px 18px 3px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Reference</td>
          <td align="right" style="padding:3px 0;font-size:13px;font-family:ui-monospace,Menlo,Consolas,monospace;color:${EMAIL_PALETTE.ink};">${escapeHtml(input.reference)}</td>
        </tr>
        <tr>
          <td style="padding:3px 18px 3px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Quotation total</td>
          <td align="right" style="padding:3px 0;font-size:15px;font-weight:700;color:${EMAIL_PALETTE.ink};">€${input.totalEur.toFixed(2)}</td>
        </tr>
      </table>
    </div>

    <p style="margin:0;color:${EMAIL_PALETTE.muted};font-size:13px;line-height:1.6;">
      Please review the attached PDF for the full breakdown. Our team will be in
      touch shortly with the next steps for payment. Questions? Just reply to
      this email.
    </p>
  `;
  return {
    subject: `Your Better Flags quotation is ready — ${input.reference}`,
    html: emailShell({ title: "Quotation ready", bodyHtml: body }),
  };
}

// ---------------------------------------------------------------------------
// Quotation Received — customer notice that their quote request was submitted.
// NO PDF, NO payment link — just a success confirmation listing the items they
// ordered. The business handles the actual quotation (PDF) separately.
// ---------------------------------------------------------------------------

export function renderQuotationReceived(input: {
  reference: string;
  customerName: string;
  itemsLines: string[];
}): { subject: string; html: string } {
  const items = input.itemsLines.length
    ? `<ul style="margin:0 0 20px;padding-left:18px;font-size:14px;line-height:1.7;color:${EMAIL_PALETTE.ink};">
         ${input.itemsLines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}
       </ul>`
    : "";
  const body = `
    <h2 style="margin:0 0 6px;font-size:20px;">Your quotation request was sent ✅</h2>
    <p style="margin:0 0 16px;color:${EMAIL_PALETTE.muted};font-size:14px;line-height:1.6;">
      ${escapeHtml(input.customerName ? `Hi ${input.customerName},` : "Hi,")}
      thanks — your quotation request was submitted successfully. Our team will
      review it and get back to you shortly with your full quotation and shipping
      details.
    </p>
    <div style="font-weight:700;font-size:13px;margin-bottom:8px;">Items requested</div>
    ${items}
    <p style="margin:0;color:${EMAIL_PALETTE.muted};font-size:12px;">
      Reference: <strong style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(input.reference)}</strong>
    </p>
  `;
  return {
    subject: `We received your quotation request — ${input.reference}`,
    html: emailShell({ title: "Quotation request received", bodyHtml: body }),
  };
}

// ---------------------------------------------------------------------------
// Quotation Copy — business/owner copy of a priced quotation. Same PDF is
// attached; this short notice goes to QUOTE_NOTIFICATION_EMAIL so the business
// keeps the quotation on file (the business is the primary target).
// ---------------------------------------------------------------------------

export function renderQuotationCopy(input: QuotationCopyInput): {
  subject: string;
  html: string;
} {
  const body = `
    <h2 style="margin:0 0 6px;font-size:20px;">Quotation generated</h2>
    <p style="margin:0 0 20px;color:${EMAIL_PALETTE.muted};font-size:13px;line-height:1.55;">
      A quotation has been priced and sent to the customer. The full document is
      attached as a PDF for your records.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:8px;">
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;width:120px;">Reference</td>
          <td style="padding:4px 0;font-family:ui-monospace,Menlo,monospace;font-size:13px;">${escapeHtml(input.reference)}</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Customer</td>
          <td style="padding:4px 0;font-size:13px;">${escapeHtml(input.customerName)} · ${escapeHtml(input.customerEmail)}</td></tr>
      <tr><td style="padding:4px 14px 4px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Total</td>
          <td style="padding:4px 0;font-size:13px;font-weight:700;">€${input.totalEur.toFixed(2)}</td></tr>
    </table>
  `;
  return {
    subject: `Quotation generated — ${input.reference}`,
    html: emailShell({ title: "Quotation generated", bodyHtml: body }),
  };
}

// ---------------------------------------------------------------------------
// Customer Invoice — sent to the shopper after Place Order. Mirrors the purple
// "Order Summary" panel on /checkout (brand purple #5757DB, white text, SKU
// chips, weight + shipping rows, 1% donation line) so the email reads like a
// receipt of the page they just confirmed.
// ---------------------------------------------------------------------------

const BRAND_PURPLE = "#5757DB";
// One legible lavender for all secondary text on the purple panel. Replaces the
// three near-identical muddy tints (#cfccf5/#d6d4f3/#e7e3e3) the panel used to
// mix; a single brighter value reads cleaner and holds contrast on the purple.
const ON_PURPLE = "#dcdbf8";

function eur(value: number, currency = "EUR"): string {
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

export function renderCustomerInvoice(input: CustomerInvoiceInput): {
  subject: string;
  html: string;
} {
  const { currency } = input;

  // A summary line in the purple panel (label left, value right).
  const summaryRow = (label: string, value: string, strong = false) => `
    <tr>
      <td style="padding:6px 0;font-size:${strong ? 16 : 14}px;color:${
        strong ? "#ffffff" : ON_PURPLE
      };font-weight:${strong ? 700 : 400};">${escapeHtml(label)}</td>
      <td align="right" style="padding:6px 0;font-size:${
        strong ? 16 : 14
      }px;color:#ffffff;font-weight:${strong ? 700 : 400};">${escapeHtml(
        value,
      )}</td>
    </tr>`;

  // One cart line inside the purple panel.
  const lineRows = input.lines
    .map((l) => {
      const skuChip = l.sku
        ? `<div style="margin:4px 0 2px;"><span style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;color:${ON_PURPLE};background:rgba(255,255,255,0.12);padding:2px 7px;border-radius:5px;letter-spacing:.3px;">${escapeHtml(
            l.sku,
          )}</span></div>`
        : "";
      const weight = l.weightEachLabel
        ? `<div style="font-size:11px;color:${ON_PURPLE};margin-bottom:4px;">${escapeHtml(
            l.weightEachLabel,
          )}</div>`
        : "";
      const details = l.details
        .map(
          (d) =>
            `<div style="font-size:12px;color:${ON_PURPLE};line-height:1.5;">${escapeHtml(
              d,
            )}</div>`,
        )
        .join("");
      const customBadge = l.isCustom
        ? `<span style="display:inline-block;font-size:9px;font-weight:800;letter-spacing:.7px;color:${BRAND_PURPLE};background:#ffffff;padding:3px 7px;border-radius:5px;vertical-align:middle;margin-right:8px;">CUSTOM</span>`
        : "";
      const thumbCell = l.imageUrl
        ? `<td style="padding:16px 14px 16px 0;border-bottom:1px solid rgba(255,255,255,0.18);vertical-align:top;width:64px;">
            <div style="width:64px;height:64px;background:#ffffff;border-radius:10px;overflow:hidden;line-height:0;">
              <img src="${escapeHtml(
                l.imageUrl,
              )}" alt="${escapeHtml(
                l.name,
              )}" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:contain;border:0;" />
            </div>
          </td>`
        : "";
      return `
      <tr>
        ${thumbCell}
        <td style="padding:16px 0;border-bottom:1px solid rgba(255,255,255,0.18);vertical-align:top;">
          <div style="font-size:15px;font-weight:700;color:#ffffff;line-height:1.4;">${customBadge}${escapeHtml(
            l.name,
          )}</div>
          ${skuChip}
          ${weight}
          ${details}
        </td>
        <td align="right" style="padding:16px 0;border-bottom:1px solid rgba(255,255,255,0.18);vertical-align:top;white-space:nowrap;">
          <div style="font-size:12px;color:${ON_PURPLE};">${l.quantity}×</div>
          <div style="font-size:15px;font-weight:700;color:#ffffff;margin-top:2px;">${escapeHtml(
            eur(l.lineTotal, currency),
          )}</div>
        </td>
      </tr>`;
    })
    .join("");

  const shipToBlock = input.shipTo
    ? `
    <div style="margin-top:18px;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:${EMAIL_PALETTE.muted};margin-bottom:4px;">Ship to</div>
      <div style="font-size:13px;color:${EMAIL_PALETTE.ink};line-height:1.55;">${input.shipTo
        .split("\n")
        .map((l) => escapeHtml(l))
        .join("<br />")}</div>
    </div>`
    : "";

  const greetingName = input.customerName
    ? `Hi ${escapeHtml(input.customerName.split(" ")[0])},`
    : "Hi,";

  // Tracking block (spec §6) — only when a shipment already exists.
  const trackingBlock = input.trackingUrl
    ? `
    <tr><td style="padding:4px 28px 14px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#EEF4FF;border:1px solid #cdddff;border-radius:12px;">
        <tr>
          <td style="padding:14px 18px;vertical-align:middle;">
            <div style="font-weight:700;font-size:14px;color:#2c2421;">Your order has shipped</div>
            <div style="font-size:12px;color:#5b504a;margin-top:2px;">${
              input.trackingCarrier
                ? escapeHtml(input.trackingCarrier) + " &middot; "
                : ""
            }Follow your delivery in real time.</div>
          </td>
          <td align="right" style="padding:14px 18px;vertical-align:middle;white-space:nowrap;">
            <a href="${escapeHtml(
              input.trackingUrl,
            )}" style="display:inline-block;padding:10px 16px;background:${BRAND_PURPLE};color:#ffffff;border-radius:8px;font-weight:700;font-size:13px;text-decoration:none;">Track shipment</a>
          </td>
        </tr>
      </table>
    </td></tr>`
    : "";

  // Payment-due callout (spec §5) — shown only for unpaid pay-by-invoice sends.
  // Mirrors the styling in invoice-issue.ts (accent button + muted text) so the
  // ask stays on-brand. Sits between the purple summary and the "Need a hand?"
  // block.
  const pay = input.invoicePayment ?? null;
  const paymentDueBlock = pay
    ? `
    <tr><td style="padding:8px 28px 14px;">
      <div style="background:${EMAIL_PALETTE.warningBg};border:1px solid ${EMAIL_PALETTE.warningBorder};border-radius:12px;padding:18px 20px;">
        <div style="font-weight:800;font-size:15px;color:${EMAIL_PALETTE.ink};margin-bottom:8px;">Payment due</div>
        <p style="margin:0 0 12px;color:${EMAIL_PALETTE.muted};font-size:14px;line-height:1.6;">
          Amount due <strong style="color:${EMAIL_PALETTE.ink};">${escapeHtml(
            eur(pay.amountDue, currency),
          )}</strong>, payable by
          <strong style="color:${EMAIL_PALETTE.ink};">${escapeHtml(pay.dueDateLabel)}</strong> (14 days).
        </p>
        ${
          pay.payLink
            ? `<p style="margin:0 0 14px;"><a href="${escapeHtml(pay.payLink)}"
                 style="display:inline-block;padding:12px 18px;background:${EMAIL_PALETTE.accent};color:#ffffff;border-radius:8px;font-weight:700;font-size:14px;text-decoration:none;">Pay online</a></p>`
            : ""
        }
        <p style="margin:0;color:${EMAIL_PALETTE.muted};font-size:13px;line-height:1.6;">
          Or pay by bank transfer to IBAN <strong style="color:${EMAIL_PALETTE.ink};">${escapeHtml(
            pay.iban,
          )}</strong>, quoting invoice <strong style="color:${EMAIL_PALETTE.ink};">${escapeHtml(
            pay.invoiceNumber,
          )}</strong>.
        </p>
      </div>
    </td></tr>`
    : "";

  const html = /* html */ `
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Your Better Flags order ${escapeHtml(input.reference)}</title>
</head>
<body style="margin:0;padding:24px;background:#FBF8F2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${EMAIL_PALETTE.ink};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid ${EMAIL_PALETTE.rule};border-radius:14px;overflow:hidden;">
    <!-- Brand header (purple) — wordmark left, logo top-right -->
    <tr><td style="background:${BRAND_PURPLE};padding:26px 28px 24px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td style="vertical-align:top;">
            <div style="font-weight:800;font-size:22px;color:#ffffff;letter-spacing:.3px;line-height:1.2;">Better Flags <span style="font-weight:500;opacity:.85;">| CiCLO Flags</span></div>
            <div style="color:${ON_PURPLE};font-size:12px;margin-top:6px;letter-spacing:.4px;text-transform:uppercase;">Order confirmation &amp; invoice</div>
          </td>
          <td align="right" style="vertical-align:middle;width:128px;padding-left:14px;">
            <img src="${escapeHtml(
              input.logoUrl,
            )}" alt="Better Flags · CiCLO" width="118" height="84" style="display:block;width:118px;height:84px;border:0;object-fit:contain;margin-left:auto;" />
          </td>
        </tr>
      </table>
    </td></tr>

    <!-- Intro + meta -->
    <tr><td style="padding:26px 28px 8px;">
      <h1 style="margin:0 0 8px;font-size:20px;color:${EMAIL_PALETTE.ink};">Thanks for your order!</h1>
      <p style="margin:0 0 18px;color:${EMAIL_PALETTE.muted};font-size:14px;line-height:1.55;">
        ${greetingName} we&apos;ve received your order and it&apos;s now being processed.
        Here&apos;s a summary of what you purchased.
      </p>
      <div style="background:#F6F4FB;border:1px solid #ECE9F8;border-radius:12px;padding:16px 18px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding:3px 18px 3px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Order reference</td>
            <td align="right" style="padding:3px 0;font-size:13px;font-family:ui-monospace,Menlo,Consolas,monospace;color:${EMAIL_PALETTE.ink};">${escapeHtml(
              input.reference,
            )}</td>
          </tr>
          <tr>
            <td style="padding:3px 18px 3px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Date</td>
            <td align="right" style="padding:3px 0;font-size:13px;color:${EMAIL_PALETTE.ink};">${escapeHtml(
              input.dateIssued,
            )}</td>
          </tr>
          ${
            input.estimatedDelivery
              ? `<tr>
            <td style="padding:3px 18px 3px 0;color:${EMAIL_PALETTE.muted};font-size:12px;">Estimated delivery</td>
            <td align="right" style="padding:3px 0;font-size:13px;font-weight:600;color:${EMAIL_PALETTE.ink};">${escapeHtml(
              input.estimatedDelivery,
            )}</td>
          </tr>`
              : ""
          }
        </table>
        ${shipToBlock}
      </div>
    </td></tr>
    ${trackingBlock}

    <!-- Purple Order Summary panel -->
    <tr><td style="padding:18px 28px 8px;">
      <div style="background:${BRAND_PURPLE};border-radius:14px 14px 0 0;padding:24px 24px 22px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:6px;">
          <tr>
            <td style="font-size:20px;font-weight:700;color:#ffffff;">Order Summary</td>
            <td align="right" style="font-size:12px;color:${ON_PURPLE};">${input.lines.reduce(
              (n, l) => n + l.quantity,
              0,
            )} ${
              input.lines.reduce((n, l) => n + l.quantity, 0) === 1
                ? "item"
                : "items"
            }</td>
          </tr>
        </table>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          ${lineRows}
        </table>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;">
          ${summaryRow("Items subtotal", eur(input.itemsSubtotal, currency))}
          ${
            input.orderFee
              ? summaryRow("Custom costs", eur(input.orderFee, currency))
              : ""
          }
          ${summaryRow("Cart weight", input.cartWeightLabel)}
          ${summaryRow(input.shippingLabel, input.shippingValue)}
          <tr><td colspan="2" style="padding:6px 0;"><div style="border-top:1px solid rgba(255,255,255,0.25);"></div></td></tr>
          ${summaryRow("Total", eur(input.total, currency), true)}
          <tr><td colspan="2" style="font-size:12px;color:${ON_PURPLE};padding-top:2px;">excl. VAT</td></tr>
        </table>

        <div style="margin-top:18px;border-top:1px solid rgba(255,255,255,0.18);padding-top:16px;text-align:center;color:#ffffff;font-size:13px;line-height:1.5;">
          We donate <strong>1%</strong> of every order &mdash; ${escapeHtml(
            eur(input.total * 0.01, currency),
          )} &mdash; to the planet.
          <div style="margin-top:10px;">
            <!-- Hosted PNG (not the Webflow SVG) — Gmail/Outlook don't render SVG. -->
            <img src="https://psjhorqfducctgsfhmbg.supabase.co/storage/v1/object/public/design-uploads/email-assets/onepct-for-the-planet.png" alt="1% For The Planet" width="116" style="width:116px;height:auto;border:0;opacity:.95;" />
          </div>
        </div>
      </div>
      <!-- Receipt torn-ticket bottom edge — purple teeth pointing down into the
           white card, echoing the /checkout panel's clip-path. The 45° gradient
           recipe only tiles gap-free when the cell is SQUARE (width == depth),
           so we use 10px×10px: dense teeth packed edge-to-edge with no flat
           blanks between them. (Degrades to a flat purple strip in Outlook,
           which strips background-image.) -->
      <div aria-hidden="true" style="height:10px;font-size:0;line-height:0;background-color:${BRAND_PURPLE};background-image:linear-gradient(45deg,#ffffff 50%,transparent 50%),linear-gradient(315deg,#ffffff 50%,transparent 50%);background-size:10px 10px;background-position:bottom left;background-repeat:repeat-x;">&nbsp;</div>
    </td></tr>
    ${paymentDueBlock}

    <tr><td style="padding:24px 28px 4px;text-align:center;">
      <div style="font-size:15px;font-weight:700;color:${EMAIL_PALETTE.ink};margin-bottom:4px;">Need a hand?</div>
      <p style="margin:0 auto;max-width:420px;color:${EMAIL_PALETTE.muted};font-size:13px;line-height:1.6;">
        Just reply to this email and our team will help with anything about your order.
      </p>
    </td></tr>

    <tr><td style="padding:20px 28px 26px;">
      <div style="border-top:1px solid ${EMAIL_PALETTE.rule};padding-top:18px;text-align:center;">
        <div style="font-weight:800;font-size:13px;letter-spacing:.5px;color:${EMAIL_PALETTE.ink};">BETTER FLAGS</div>
        <div style="color:${EMAIL_PALETTE.muted};font-size:11px;margin-top:5px;line-height:1.7;">
          Flags that leave no trace &middot; Ronde Tocht 11, 1507CC Zaandam<br />
          <a href="mailto:contact@betterflags.eu" style="color:${BRAND_PURPLE};text-decoration:none;font-weight:600;">contact@betterflags.eu</a>
        </div>
      </div>
    </td></tr>
  </table>
</body>
</html>`;

  return {
    subject: pay
      ? `Your Better Flags invoice ${pay.invoiceNumber} — due ${pay.dueDateLabel}`
      : `Your Better Flags order — ${input.reference}`,
    html,
  };
}
