import Link from "next/link";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ClearCartOnMount from "../success/ClearCartOnMount";

/**
 * Confirmation screen for pay-by-invoice (business) orders (Phase 4). The order
 * is recorded as `invoiced` (due in 14 days); the invoice PDF + payment link +
 * IBAN have already been emailed to the customer by /api/checkout. This page
 * confirms that and clears the local cart, same as /order/success.
 */

export const dynamic = "force-dynamic";

export default async function InvoicedPage({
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
                <h1 style={{ fontSize: 32, fontWeight: 700, margin: "0 0 16px" }}>
                  Order placed — invoice on its way
                </h1>
                <p
                  style={{
                    fontSize: 16,
                    lineHeight: 1.55,
                    color: "#5b504a",
                    margin: "0 0 24px",
                  }}
                >
                  Thanks for your order. We&apos;ve emailed your invoice as a PDF
                  with the amount due, the payment link, and our bank details.
                  Payment is due within <strong>14 days</strong>.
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
