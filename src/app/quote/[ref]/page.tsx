import { notFound } from "next/navigation";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import PayNowButton from "./PayNowButton";
import AcceptInvoiceButton from "./AcceptInvoiceButton";

/**
 * Customer-facing quotation page reached from the "Your quote is ready"
 * email. Same field set as quotationform bf.pdf, rendered as a Better
 * Flags page (not a PDF). Shows the cart breakdown + manual shipping
 * line + total. A Pay Now button creates a Stripe Checkout session that
 * charges the quoted total in one go.
 *
 * Quote requests that haven't been priced yet (status =
 * awaiting_shipping_quote) render a "pending" notice instead.
 *
 * See skills/cartInterceptor.md and skills/jobOrderEmail.md.
 */

export const dynamic = "force-dynamic";

type Item = {
  kind?: string;
  flagName?: string;
  productName?: string;
  description?: string;
  skuLabel?: string;
  quantity?: number;
  unitPrice?: number;
  unitAmount?: number;
  unitAmountCents?: number;
  selections?: {
    model?: { name?: string };
    size?: { name?: string };
    configuration?: { name?: string };
  };
};

const BETTER_FLAGS_FROM = {
  name: "BETTER FLAGS",
  address: "Ronde Tocht 11",
  postal: "1507CC Zaandam",
  email: "contact@hemptex.earth",
  vat: "NL862032763B01",
  reg: "81271328",
  iban: "NL19RABO0363148507",
};

function eur(cents: number): string {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

export default async function QuotePage({
  params,
}: {
  params: Promise<{ ref: string }>;
}) {
  const { ref } = await params;
  const supabase = createSupabaseAdminClient();
  const { data: order } = await supabase
    .from("stripe_orders")
    .select(
      "reference, status, items, currency, customer_email, customer_name, amount_total_cents, created_at",
    )
    .eq("reference", ref)
    .maybeSingle();
  if (!order) notFound();

  const items: Item[] = Array.isArray(order.items)
    ? (order.items as Item[])
    : [];

  const created = order.created_at
    ? new Date(order.created_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "";

  const isPending = order.status === "awaiting_shipping_quote";
  const isQuoted = order.status === "quoted";
  const isPaid = order.status === "paid";

  const customerLines = items.filter(
    (i) => i.kind !== "shipping_quote" && i.kind !== "ship_to",
  );
  const shippingLine = items.find((i) => i.kind === "shipping_quote");

  let subtotalCents = 0;
  for (const i of customerLines) {
    const unit =
      Number((i as { unitPrice?: number }).unitPrice) ||
      Number((i as { unitAmount?: number }).unitAmount) / 100 ||
      0;
    const qty = Number(i.quantity) || 0;
    subtotalCents += Math.round(unit * qty * 100);
  }
  const shippingCents = shippingLine?.unitAmountCents ?? 0;
  const totalCents = order.amount_total_cents ?? subtotalCents + shippingCents;

  return (
    <div className="page-wrapper">
      <Navigation />
      <main className="main-wrapper">
        <section style={{ padding: "140px 0 80px", background: "#fff" }}>
          <div className="container-large">
            <div className="padding-global">
              <div
                style={{
                  maxWidth: 820,
                  margin: "0 auto",
                  fontFamily: "Spacegrotesk, Arial, sans-serif",
                  color: "#2c2421",
                }}
              >
                {/* Banner */}
                <div
                  style={{
                    background: "#5757DB",
                    color: "#fff",
                    borderRadius: 12,
                    padding: "20px 24px",
                    marginBottom: 24,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        opacity: 0.8,
                        letterSpacing: 1,
                      }}
                    >
                      QUOTATION
                    </div>
                    <div
                      style={{
                        fontSize: 22,
                        fontWeight: 800,
                        marginTop: 2,
                      }}
                    >
                      Better Flags · {order.reference}
                    </div>
                  </div>
                  <div style={{ fontSize: 13, textAlign: "right" }}>
                    {isPaid ? "Paid" : isQuoted ? "Awaiting payment" : "Awaiting carrier rate"}
                  </div>
                </div>

                {/* FROM / TO */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 24,
                    marginBottom: 24,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "#5b504a",
                        letterSpacing: 1,
                      }}
                    >
                      FROM
                    </div>
                    <div style={{ fontWeight: 700, marginTop: 4 }}>
                      {BETTER_FLAGS_FROM.name}
                    </div>
                    <div style={{ fontSize: 13, color: "#2c2421" }}>
                      {BETTER_FLAGS_FROM.address}
                      <br />
                      {BETTER_FLAGS_FROM.postal}
                      <br />
                      {BETTER_FLAGS_FROM.email}
                      <br />
                      VAT no.: {BETTER_FLAGS_FROM.vat}
                      <br />
                      Register no.: {BETTER_FLAGS_FROM.reg}
                      <br />
                      IBAN: {BETTER_FLAGS_FROM.iban}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "#5b504a",
                        letterSpacing: 1,
                      }}
                    >
                      TO
                    </div>
                    <div style={{ fontWeight: 700, marginTop: 4 }}>
                      {order.customer_name || "Customer"}
                    </div>
                    <div style={{ fontSize: 13, color: "#2c2421" }}>
                      {order.customer_email}
                    </div>
                    <div
                      style={{
                        marginTop: 14,
                        fontSize: 12,
                        color: "#5b504a",
                      }}
                    >
                      DATE: {created}
                      <br />
                      REFERENCE: {order.reference}
                    </div>
                  </div>
                </div>

                {/* Line items */}
                <table
                  role="presentation"
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    marginBottom: 24,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#2c3a52",
                        color: "#fff",
                      }}
                    >
                      <th
                        style={{
                          textAlign: "left",
                          padding: "10px 12px",
                          fontSize: 12,
                          width: 64,
                        }}
                      >
                        Qty
                      </th>
                      <th
                        style={{
                          textAlign: "left",
                          padding: "10px 12px",
                          fontSize: 12,
                        }}
                      >
                        Description
                      </th>
                      <th
                        style={{
                          textAlign: "right",
                          padding: "10px 12px",
                          fontSize: 12,
                          width: 110,
                        }}
                      >
                        Price
                      </th>
                      <th
                        style={{
                          textAlign: "right",
                          padding: "10px 12px",
                          fontSize: 12,
                          width: 110,
                        }}
                      >
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {customerLines.map((i, idx) => {
                      const unitEur =
                        Number((i as { unitPrice?: number }).unitPrice) ||
                        Number((i as { unitAmount?: number }).unitAmount) /
                          100 ||
                        0;
                      const qty = Number(i.quantity) || 0;
                      const lineTotalCents = Math.round(unitEur * qty * 100);
                      const label =
                        i.kind === "custom"
                          ? `${i.flagName ?? "Custom flag"} ${
                              i.selections?.model?.name
                                ? `· ${i.selections.model.name}`
                                : ""
                            } ${
                              i.selections?.size?.name
                                ? `· ${i.selections.size.name}`
                                : ""
                            } ${
                              i.selections?.configuration?.name
                                ? `· ${i.selections.configuration.name}`
                                : ""
                            }`.trim()
                          : `${i.productName ?? "Item"} ${
                              i.skuLabel ? `· ${i.skuLabel}` : ""
                            }`.trim();
                      return (
                        <tr
                          key={idx}
                          style={{ borderBottom: "1px solid #e7e2da" }}
                        >
                          <td style={{ padding: "12px", verticalAlign: "top" }}>
                            {qty}
                          </td>
                          <td
                            style={{
                              padding: "12px",
                              verticalAlign: "top",
                              fontSize: 14,
                            }}
                          >
                            {label}
                          </td>
                          <td
                            style={{
                              padding: "12px",
                              textAlign: "right",
                              verticalAlign: "top",
                              fontSize: 14,
                            }}
                          >
                            {eur(Math.round(unitEur * 100))}
                          </td>
                          <td
                            style={{
                              padding: "12px",
                              textAlign: "right",
                              verticalAlign: "top",
                              fontSize: 14,
                            }}
                          >
                            {eur(lineTotalCents)}
                          </td>
                        </tr>
                      );
                    })}
                    <tr style={{ borderBottom: "1px solid #e7e2da" }}>
                      <td style={{ padding: "12px" }}>1</td>
                      <td
                        style={{
                          padding: "12px",
                          fontSize: 14,
                          color: isPending ? "#5b504a" : undefined,
                          fontStyle: isPending ? "italic" : "normal",
                        }}
                      >
                        {isPending
                          ? "Shipping cost — awaiting manual carrier rate"
                          : "Manual shipping quote"}
                      </td>
                      <td
                        style={{
                          padding: "12px",
                          textAlign: "right",
                          fontSize: 14,
                        }}
                      >
                        {isPending ? "—" : eur(shippingCents)}
                      </td>
                      <td
                        style={{
                          padding: "12px",
                          textAlign: "right",
                          fontSize: 14,
                        }}
                      >
                        {isPending ? "—" : eur(shippingCents)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3} style={{ padding: "16px 12px", textAlign: "right", fontWeight: 700 }}>
                        Total
                      </td>
                      <td
                        style={{
                          padding: "16px 12px",
                          textAlign: "right",
                          fontWeight: 800,
                          color: "#5757DB",
                          fontSize: 18,
                        }}
                      >
                        {isPending ? "Pending" : eur(totalCents)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* CTA */}
                {isPending && (
                  <div
                    style={{
                      background: "#FFF4E5",
                      border: "1px solid #F6C97A",
                      color: "#7a4a00",
                      padding: 14,
                      borderRadius: 10,
                      fontSize: 13,
                      lineHeight: 1.55,
                    }}
                  >
                    Our team is still pricing the carrier rate for your
                    destination. You&apos;ll receive an email as soon as the
                    quote is ready — usually within one business day.
                  </div>
                )}
                {isQuoted && (
                  <>
                    <PayNowButton reference={order.reference} totalCents={totalCents} />
                    <AcceptInvoiceButton reference={order.reference} />
                  </>
                )}
                {isPaid && (
                  <div
                    style={{
                      background: "#EEF8EE",
                      border: "1px solid #BFE3C0",
                      color: "#1F5128",
                      padding: 14,
                      borderRadius: 10,
                      fontSize: 13,
                      lineHeight: 1.55,
                    }}
                  >
                    Payment received — thanks! Production will start shortly.
                  </div>
                )}

                <div
                  style={{
                    marginTop: 28,
                    paddingTop: 16,
                    borderTop: "1px solid #e7e2da",
                    fontSize: 12,
                    color: "#5b504a",
                    lineHeight: 1.55,
                  }}
                >
                  Thank you for your trust. Questions? Reply to{" "}
                  <a href="mailto:contact@betterflags.eu" style={{ color: "#5757DB" }}>
                    contact@betterflags.eu
                  </a>
                  .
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
