import Link from "next/link";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ClearCartOnMount from "./ClearCartOnMount";

export const dynamic = "force-dynamic";

type Search = {
  session_id?: string;
  payment_intent?: string;
  redirect_status?: string;
  ref?: string;
};

export default async function OrderSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { session_id, payment_intent, redirect_status, ref } =
    await searchParams;
  let amount: number | null = null;
  let email: string | null = null;
  let reference: string | null = null;
  // True when a delayed-notification method (iDEAL/Bancontact/SEPA/Klarna)
  // completed checkout but funds haven't cleared yet — the session returns
  // `unpaid` here and the webhook is holding the order in `processing_payment`
  // until `async_payment_succeeded`. See skills/stripe_integration.md §4.4.
  let processing = false;

  if (session_id) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(session_id);
      amount = (session.amount_total ?? 0) / 100;
      email = session.customer_details?.email ?? null;
      reference = session.client_reference_id ?? null;
      processing =
        session.payment_status !== "paid" &&
        session.payment_status !== "no_payment_required";
      // If the webhook hasn't fired yet (e.g. local dev without `stripe
      // listen`), defensively flip the row to paid here so the order
      // doesn't sit in "pending". Only for confirmed-paid sessions — async
      // methods stay in `processing_payment` until the webhook clears them.
      if (session.payment_status === "paid" && reference) {
        const supabase = createSupabaseAdminClient();
        await supabase
          .from("stripe_orders")
          .update({
            status: "paid",
            customer_email: email,
            customer_name: session.customer_details?.name ?? null,
            stripe_payment_intent_id:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id ?? null,
          })
          .eq("reference", reference);
      }
    } catch {
      // If retrieval fails (bad id, stale session), still render a graceful page.
    }
  } else if (payment_intent) {
    // Embedded Payment Element return (spec §5). The webhook fulfils the order
    // (payment_intent.succeeded); this page only reflects the outcome. We do NOT
    // flip the row here — letting the webhook own fulfilment keeps the receipt +
    // Intervlag dispatch from being skipped by a premature "paid".
    reference = ref ?? null;
    try {
      const intent = await getStripe().paymentIntents.retrieve(payment_intent);
      amount = (intent.amount ?? 0) / 100;
      email = intent.receipt_email ?? null;
      reference = ref ?? intent.metadata?.reference ?? null;
      processing = intent.status === "processing";
    } catch {
      processing = redirect_status === "processing";
    }
  }

  return (
    <div className="page-wrapper">
      <Navigation />
      <main
        className="main-wrapper"
        style={{ minHeight: "60vh", display: "flex", alignItems: "center" }}
      >
        <div className="container-large">
          <div className="padding-global">
            <div
              style={{
                maxWidth: 560,
                margin: "0 auto",
                textAlign: "center",
                padding: "48px 0",
                fontFamily: "Spacegrotesk, Arial, sans-serif",
              }}
            >
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  background: processing ? "#c77d00" : "#2e7d32",
                  color: "#fff",
                  fontSize: 30,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 16,
                }}
                aria-hidden
              >
                {processing ? "⏳" : "✓"}
              </div>
              <h1 style={{ fontSize: 32, marginBottom: 12 }}>
                {processing ? "Payment processing" : "Thanks for your order!"}
              </h1>
              {processing && (
                <p style={{ fontSize: 16, color: "#2c2421", lineHeight: 1.5 }}>
                  Your order is in. Some payment methods (like iDEAL or bank
                  transfer) take a little longer to confirm. We&rsquo;ll email
                  you as soon as the payment clears and your order is confirmed
                  &mdash; no further action needed.
                </p>
              )}
              {amount !== null && (
                <p style={{ fontSize: 18, color: "#2c2421" }}>
                  {processing ? "Order total:" : "Total charged:"}{" "}
                  <strong>
                    {new Intl.NumberFormat("en-IE", {
                      style: "currency",
                      currency: "EUR",
                    }).format(amount)}
                  </strong>
                </p>
              )}
              {email && (
                <p style={{ color: "#7e6f67" }}>
                  {processing ? (
                    <>
                      We&rsquo;ll send your confirmation to{" "}
                      <strong>{email}</strong> once payment clears.
                    </>
                  ) : (
                    <>
                      A receipt is on its way to <strong>{email}</strong>.
                    </>
                  )}
                </p>
              )}
              {reference && (
                <p style={{ color: "#7e6f67", fontSize: 13 }}>
                  Reference: <code>{reference}</code>
                </p>
              )}
              <div style={{ marginTop: 24 }}>
                <Link
                  href="/ready-to-buy"
                  className="button is-secondary w-inline-block"
                  style={{ display: "inline-flex" }}
                >
                  <div className="btn_text">Continue shopping</div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
      <ClearCartOnMount />
    </div>
  );
}
