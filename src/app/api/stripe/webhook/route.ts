import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
// Webhook routes must NOT be cached.
export const dynamic = "force-dynamic";

/**
 * Stripe webhook endpoint.
 * - Verifies the signature using STRIPE_WEBHOOK_SECRET.
 * - On `checkout.session.completed`, marks the matching `stripe_orders`
 *   row as paid and stores the customer's email/name + payment intent id.
 *
 * Configure in Stripe Dashboard → Developers → Webhooks:
 *   URL:       https://<your-domain>/api/stripe/webhook
 *   Events:    checkout.session.completed, checkout.session.expired
 *   Save the signing secret into STRIPE_WEBHOOK_SECRET.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured" },
      { status: 500 },
    );
  }

  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }
  const raw = await request.text();

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(raw, sig, secret);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Invalid signature: ${err.message}`
            : "Invalid signature",
      },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdminClient();

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const reference = session.client_reference_id ?? session.metadata?.reference;
    if (!reference) {
      return NextResponse.json({ received: true, ignored: "no reference" });
    }
    await supabase
      .from("stripe_orders")
      .update({
        status: "paid",
        stripe_payment_intent_id:
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null,
        customer_email: session.customer_details?.email ?? null,
        customer_name: session.customer_details?.name ?? null,
      })
      .eq("reference", reference);
  } else if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const reference = session.client_reference_id ?? session.metadata?.reference;
    if (reference) {
      await supabase
        .from("stripe_orders")
        .update({
          status: event.type === "checkout.session.expired" ? "expired" : "failed",
        })
        .eq("reference", reference);
    }
  }

  return NextResponse.json({ received: true });
}
