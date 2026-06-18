import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Customer Pay Now → fresh Stripe Checkout Session for the quoted total.
 *
 * Behaviour:
 *  - Only `status === "quoted"` orders may pay here (anything else is a
 *    misuse and gets rejected with 400).
 *  - One line item carrying the full quoted amount. We do NOT itemise on
 *    Stripe — the quote page already showed the breakdown; on Stripe the
 *    customer just sees one "Better Flags · <ref>" charge.
 *  - On success, Stripe returns to /order/success and the same webhook
 *    that handles standard orders flips the row to `paid`.
 *
 * See skills/cartInterceptor.md.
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
      "reference, status, amount_total_cents, currency, customer_email, customer_name",
    )
    .eq("reference", ref)
    .maybeSingle();
  if (fetchErr) {
    return NextResponse.json(
      { error: `Could not load order: ${fetchErr.message}` },
      { status: 500 },
    );
  }
  if (!order) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }
  if (order.status === "paid") {
    return NextResponse.json(
      { error: "This quote has already been paid." },
      { status: 400 },
    );
  }
  if (order.status !== "quoted") {
    return NextResponse.json(
      {
        error: `Quote is in status ${order.status}; cannot pay yet.`,
      },
      { status: 400 },
    );
  }
  if (!order.amount_total_cents || order.amount_total_cents <= 0) {
    return NextResponse.json(
      { error: "Quote has no total set." },
      { status: 400 },
    );
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    new URL(request.url).origin;
  const currency = (order.currency ?? "EUR").toLowerCase();

  let session;
  try {
    const stripe = getStripe();
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: order.reference,
      customer_email: order.customer_email ?? undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency,
            product_data: {
              name: `Better Flags · Quote ${order.reference}`,
              description: `Order total including manual shipping quote.`,
            },
            unit_amount: order.amount_total_cents,
          },
        },
      ],
      phone_number_collection: { enabled: true },
      automatic_tax: { enabled: false },
      success_url: `${siteUrl}/order/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/quote/${order.reference}`,
      metadata: {
        reference: order.reference,
        source: "quote_pay",
        has_custom: "0",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not create Stripe Checkout session.",
      },
      { status: 500 },
    );
  }

  await supabase
    .from("stripe_orders")
    .update({ stripe_session_id: session.id })
    .eq("reference", order.reference);

  if (!session.url) {
    return NextResponse.json(
      { error: "Stripe did not return a checkout URL." },
      { status: 500 },
    );
  }
  return NextResponse.json({ url: session.url, reference: order.reference });
}
