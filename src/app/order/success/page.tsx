import Link from "next/link";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ClearCartOnMount from "./ClearCartOnMount";

export const dynamic = "force-dynamic";

type Search = { session_id?: string };

export default async function OrderSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { session_id } = await searchParams;
  let amount: number | null = null;
  let email: string | null = null;
  let reference: string | null = null;

  if (session_id) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(session_id);
      amount = (session.amount_total ?? 0) / 100;
      email = session.customer_details?.email ?? null;
      reference = session.client_reference_id ?? null;
      // If the webhook hasn't fired yet (e.g. local dev without `stripe
      // listen`), defensively flip the row to paid here so the order
      // doesn't sit in "pending".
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
                  background: "#2e7d32",
                  color: "#fff",
                  fontSize: 30,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 16,
                }}
                aria-hidden
              >
                ✓
              </div>
              <h1 style={{ fontSize: 32, marginBottom: 12 }}>
                Thanks for your order!
              </h1>
              {amount !== null && (
                <p style={{ fontSize: 18, color: "#2c2421" }}>
                  Total charged:{" "}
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
                  A receipt is on its way to <strong>{email}</strong>.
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
        <Footer />
      </main>
      <ClearCartOnMount />
    </div>
  );
}
