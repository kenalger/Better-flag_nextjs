import Link from "next/link";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ClearCartOnMount from "../success/ClearCartOnMount";

/**
 * Placeholder confirmation screen for Cart Interceptor (Zone 3 + >2 kg)
 * orders routed into the manual quote workflow. See PDF "Check out page →
 * Cart Interceptor Logic" and skills/cartInterceptor.md.
 *
 * What this page MUST do today:
 *  - Tell the customer their request is received and they'll be contacted.
 *  - Show the order reference so support can correlate it.
 *  - Clear the local cart (same pattern as /order/success).
 *
 * What this page does NOT do yet (deferred to the full Cart Interceptor PR):
 *  - Render the actual quote details (admin has not entered a shipping
 *    cost at this point — the row is in `awaiting_shipping_quote` status).
 *  - Show a payment link (sent later by email from admin dashboard).
 *  - Display DDU / B2B terms acknowledgements that the customer agreed to.
 *
 * Intentionally minimal copy + layout — the empty-screen placeholder the
 * owner asked for. Full design lands with the Interceptor build.
 */

export const dynamic = "force-dynamic";

export default async function AwaitingQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;

  return (
    <div className="page-wrapper">
      <Navigation />
      <ClearCartOnMount />
      <main className="main-wrapper">
        <section style={{ padding: "140px 0 80px", background: "#fff" }}>
          <div className="container-large">
            <div className="padding-global">
              <div
                style={{
                  maxWidth: 640,
                  margin: "0 auto",
                  textAlign: "center",
                  fontFamily: "Spacegrotesk, Arial, sans-serif",
                  color: "#2c2421",
                }}
              >
                <h1
                  style={{
                    fontSize: 32,
                    fontWeight: 700,
                    margin: "0 0 16px",
                  }}
                >
                  Quote request received
                </h1>
                <p
                  style={{
                    fontSize: 16,
                    lineHeight: 1.55,
                    color: "#5b504a",
                    margin: "0 0 24px",
                  }}
                >
                  Thanks — your international order over 2&nbsp;kg has been
                  queued for a manual shipping quote. Our team will price the
                  carrier rate and email you a quotation with a Pay Now link,
                  usually within one business day.
                </p>

                {ref && (
                  <div
                    style={{
                      display: "inline-block",
                      padding: "10px 16px",
                      borderRadius: 8,
                      background: "#FBF8F2",
                      border: "1px solid #e7e2da",
                      fontFamily:
                        "ui-monospace, SFMono-Regular, Menlo, monospace",
                      fontSize: 13,
                      color: "#2c2421",
                      marginBottom: 28,
                    }}
                  >
                    Reference: <strong>{ref}</strong>
                  </div>
                )}

                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    justifyContent: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <Link
                    href="/"
                    className="button w-inline-block"
                    style={{ display: "inline-flex" }}
                  >
                    <div className="btn_text">Back to home</div>
                    <div className="btn_overlay" />
                  </Link>
                  <Link
                    href="/custom-flags"
                    className="button is-secondary w-inline-block"
                    style={{ display: "inline-flex" }}
                  >
                    <div className="btn_text">Keep browsing</div>
                    <div className="btn_overlay" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
        <Footer />
      </main>
    </div>
  );
}
