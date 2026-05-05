import Link from "next/link";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";

export default function OrderCancelledPage() {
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
              <h1 style={{ fontSize: 32, marginBottom: 12 }}>
                Order cancelled
              </h1>
              <p style={{ color: "#7e6f67" }}>
                No charge was made. Your cart is still saved — pick up where
                you left off whenever you&apos;re ready.
              </p>
              <div style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center" }}>
                <Link
                  href="/ready-to-buy"
                  className="button is-secondary w-inline-block"
                  style={{ display: "inline-flex" }}
                >
                  <div className="btn_text">Keep shopping</div>
                </Link>
              </div>
            </div>
          </div>
        </div>
        <Footer />
      </main>
    </div>
  );
}
