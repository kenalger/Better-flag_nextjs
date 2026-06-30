import { buildInvoicePdf, type QuotationOrder } from "./quotation";
import type { PaymentState } from "./quotation-pdf";
import { sendEmail, emailShell, EMAIL_PALETTE, escapeHtml } from "./email";
import type { createSupabaseAdminClient } from "./supabase/server";

/**
 * Invoice issuance (Checkout & Payments spec §6/§7, Phase 4). Shared by the
 * pay-by-invoice checkout path and (later) the quote→invoice accept flow: render
 * the Moneybird-style invoice PDF for an order and email it to the customer with
 * the PDF attached.
 *
 * Scope boundary: this issues the customer-facing document only. It is NOT a
 * ledger — the books live in the owner's external accounting tool.
 */

// Business IBAN shown on the invoice for bank-transfer payment (matches the
// quotation PDF FROM block).
export const BETTER_FLAGS_IBAN = "NL19RABO0363148507";

/**
 * Provisional invoice number `INV-YYYY-####` — a per-year counter of issued
 * invoices. THE single place numbering lives, so D3 (gapless legal numbering,
 * the accountant's call) has one function to replace. Counts every row that
 * already has an `invoice_number` this year (paid or unpaid) so the three issue
 * paths — pay-by-invoice checkout, quote-accept, and paid-business fulfilment —
 * never collide.
 */
export async function nextProvisionalInvoiceNumber(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  now: Date,
): Promise<string> {
  const year = now.getFullYear();
  const { count } = await supabase
    .from("stripe_orders")
    .select("reference", { count: "exact", head: true })
    .not("invoice_number", "is", null)
    .gte("created_at", `${year}-01-01T00:00:00.000Z`);
  return `INV-${year}-${String((count ?? 0) + 1).padStart(4, "0")}`;
}

/** 14-day payment term (spec §5). Returns both an ISO timestamp (DB) and a
 *  dd-mm-yyyy label (PDF/email). `now` is passed in so callers stay testable. */
export function dueDatePlus14(now: Date): { iso: string; label: string } {
  const d = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return { iso: d.toISOString(), label: `${dd}-${mm}-${d.getFullYear()}` };
}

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

/**
 * Render the invoice PDF for `order` in the given payment state and email it to
 * the customer with the PDF attached. Best-effort delivery (logs, never throws)
 * so issuing an invoice never blocks the order being recorded.
 */
export async function sendInvoiceEmail(args: {
  order: QuotationOrder;
  customerEmail: string;
  customerName?: string | null;
  invoiceNumber: string;
  amountTotal: number; // euros, incl. VAT
  currency?: string;
  paymentState: PaymentState;
}): Promise<void> {
  const currency = args.currency ?? "EUR";
  let pdfBase64: string | null = null;
  try {
    const pdf = await buildInvoicePdf(args.order, {
      invoiceNumber: args.invoiceNumber,
      paymentState: args.paymentState,
    });
    pdfBase64 = Buffer.from(pdf).toString("base64");
  } catch (err) {
    console.error(`[invoice] PDF render failed for ${args.invoiceNumber}:`, err);
  }

  const greeting = args.customerName
    ? `Hi ${escapeHtml(args.customerName.split(" ")[0])},`
    : "Hi,";

  const due = args.paymentState.kind === "due" ? args.paymentState : null;
  const dueLine = due
    ? `<p style="margin:0 0 12px;color:${EMAIL_PALETTE.muted};font-size:14px;line-height:1.6;">
         Amount due <strong>${escapeHtml(eur(args.amountTotal, currency))}</strong>,
         payable by <strong>${escapeHtml(due.dueDate)}</strong> (14 days).
       </p>`
    : "";
  const payButton =
    due && due.payLink
      ? `<p style="margin:0 0 16px;"><a href="${escapeHtml(due.payLink)}"
           style="display:inline-block;padding:12px 18px;background:${EMAIL_PALETTE.accent};color:#fff;border-radius:8px;font-weight:700;font-size:14px;text-decoration:none;">Pay online</a></p>`
      : "";
  const ibanLine = due
    ? `<p style="margin:0;color:${EMAIL_PALETTE.muted};font-size:13px;line-height:1.6;">
         Or pay by bank transfer to IBAN <strong>${escapeHtml(due.iban ?? BETTER_FLAGS_IBAN)}</strong>,
         quoting invoice <strong>${escapeHtml(args.invoiceNumber)}</strong>.
       </p>`
    : "";

  const body = `
    <h2 style="margin:0 0 8px;font-size:20px;color:${EMAIL_PALETTE.ink};">Your invoice ${escapeHtml(args.invoiceNumber)}</h2>
    <p style="margin:0 0 14px;color:${EMAIL_PALETTE.muted};font-size:14px;line-height:1.6;">
      ${greeting} thanks for your order — your invoice is attached as a PDF.
    </p>
    ${dueLine}
    ${payButton}
    ${ibanLine}
  `;

  const res = await sendEmail({
    to: args.customerEmail,
    subject: `Invoice ${args.invoiceNumber} — Better Flags`,
    html: emailShell({ title: `Invoice ${args.invoiceNumber}`, bodyHtml: body }),
    replyTo: "contact@betterflags.eu",
    attachments: pdfBase64
      ? [
          {
            filename: `Invoice-${args.invoiceNumber}.pdf`,
            content: pdfBase64,
            type: "application/pdf",
          },
        ]
      : undefined,
  });
  if (!res.ok) {
    console.error(`[invoice] email failed for ${args.invoiceNumber}:`, res.error);
  }
}
