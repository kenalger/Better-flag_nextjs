import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  sendInvoiceEmail,
  dueDatePlus14,
  nextProvisionalInvoiceNumber,
  BETTER_FLAGS_IBAN,
} from "@/lib/invoice-issue";
import { toInvoiceNumber, type QuotationOrder } from "@/lib/quotation";

/**
 * Accept a quote → convert it to a payable invoice (Checkout & Payments spec §6,
 * step 4.3). The quote and invoice are the SAME document; accepting flips the
 * status to `invoiced` (due +14d), assigns an INV number, mints a Stripe Payment
 * Link, and emails the invoice PDF. Idempotent: a second accept returns the same
 * confirmation rather than issuing a second invoice.
 *
 * ⚠️ Provisional `INV-YYYY-####` numbering until D3 (gapless legality) lands.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ ref: string }> },
) {
  const { ref } = await params;
  const supabase = createSupabaseAdminClient();

  const { data: order, error: fetchErr } = await supabase
    .from("stripe_orders")
    .select(
      "reference, status, financial_status, amount_total_cents, currency, customer_email, customer_name, items, invoice_number, created_at",
    )
    .eq("reference", ref)
    .maybeSingle();
  if (fetchErr) {
    return NextResponse.json(
      { error: `Could not load quote: ${fetchErr.message}` },
      { status: 500 },
    );
  }
  if (!order) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }
  if (order.status === "paid") {
    return NextResponse.json(
      { error: "This order has already been paid." },
      { status: 400 },
    );
  }
  // Already accepted → idempotent: just point at the confirmation.
  if (order.financial_status === "invoiced" || order.invoice_number) {
    return NextResponse.json({
      url: `/order/invoiced?ref=${order.reference}`,
      reference: order.reference,
    });
  }
  if (!order.amount_total_cents || order.amount_total_cents <= 0) {
    return NextResponse.json(
      { error: "This quote isn't priced yet — please wait for the total." },
      { status: 400 },
    );
  }

  const now = new Date();
  // Linked numbers (spec §6): the invoice takes the SAME core as the quote
  // (Q-2041 → INV-2041). The quote number lives on the order's `quote_meta`
  // pseudo-line. Only fall back to a fresh number if the quote has none.
  const items = Array.isArray(order.items)
    ? (order.items as Array<{ kind?: string; quoteNumber?: string | null }>)
    : [];
  const quoteNumber =
    items.find((i) => i.kind === "quote_meta")?.quoteNumber ?? null;
  const invoiceNumber = quoteNumber
    ? toInvoiceNumber(quoteNumber)
    : await nextProvisionalInvoiceNumber(supabase, now);
  const due = dueDatePlus14(now);
  const currency = order.currency ?? "EUR";

  // Durable Stripe Payment Link (best-effort).
  let payLink = "";
  if (process.env.STRIPE_SECRET_KEY) {
    try {
      const stripe = getStripe();
      const price = await stripe.prices.create({
        currency: currency.toLowerCase(),
        unit_amount: order.amount_total_cents,
        product_data: { name: `Invoice ${invoiceNumber}` },
      });
      const link = await stripe.paymentLinks.create({
        line_items: [{ price: price.id, quantity: 1 }],
        metadata: { reference: order.reference, invoice_number: invoiceNumber },
      });
      payLink = `${link.url}?client_reference_id=${encodeURIComponent(order.reference)}`;
    } catch (err) {
      console.error(`[accept] payment link failed for ${order.reference}:`, err);
    }
  }

  const { error: updErr } = await supabase
    .from("stripe_orders")
    .update({
      status: "invoiced",
      financial_status: "invoiced",
      payment_method: "invoice",
      invoice_number: invoiceNumber,
      due_at: due.iso,
    })
    .eq("reference", order.reference)
    .neq("status", "paid");
  if (updErr) {
    return NextResponse.json(
      { error: `Could not issue invoice: ${updErr.message}` },
      { status: 500 },
    );
  }

  if (order.customer_email) {
    const qOrder: QuotationOrder = {
      reference: order.reference,
      quoteNumber: invoiceNumber,
      items: order.items,
      currency,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
      amount_total_cents: order.amount_total_cents,
      created_at: order.created_at,
    };
    await sendInvoiceEmail({
      order: qOrder,
      customerEmail: order.customer_email,
      customerName: order.customer_name,
      invoiceNumber,
      amountTotal: order.amount_total_cents / 100,
      currency,
      paymentState: {
        kind: "due",
        dueDate: due.label,
        payLink,
        iban: BETTER_FLAGS_IBAN,
      },
    });
  }

  return NextResponse.json({
    url: `/order/invoiced?ref=${order.reference}`,
    reference: order.reference,
  });
}
