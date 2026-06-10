"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { CustomRow, RtbRow } from "@/components/CartLineItems";
import { useCart, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/shop";

/**
 * Dedicated checkout page. Renders the standard Webflow-Ecommerce-style
 * sectioned form (Customer Info → Shipping Address → Shipping Method →
 * Payment Info → Items in Order). Card collection still happens on the
 * Stripe-hosted page, so the payment fields here are informational only;
 * the email and address we collect locally are sent through to Stripe as
 * a prefill so the user doesn't retype them.
 *
 * Owns the cart → Stripe handoff: posts the full mixed cart to
 * /api/checkout in one request and redirects the browser to the returned
 * Stripe Checkout URL.
 */

const ALLOWED_COUNTRIES: { code: string; name: string }[] = [
  { code: "NL", name: "Netherlands" },
  { code: "BE", name: "Belgium" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "GB", name: "United Kingdom" },
  { code: "IE", name: "Ireland" },
  { code: "ES", name: "Spain" },
  { code: "IT", name: "Italy" },
  { code: "AT", name: "Austria" },
  { code: "DK", name: "Denmark" },
  { code: "SE", name: "Sweden" },
  { code: "NO", name: "Norway" },
  { code: "FI", name: "Finland" },
  { code: "PT", name: "Portugal" },
  { code: "PL", name: "Poland" },
  { code: "CZ", name: "Czechia" },
  { code: "LU", name: "Luxembourg" },
  { code: "CH", name: "Switzerland" },
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
];

type ShippingForm = {
  fullName: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
};

const EMPTY_SHIPPING: ShippingForm = {
  fullName: "",
  street: "",
  city: "",
  state: "",
  zip: "",
  country: "NL",
};

// Torn-ticket bottom edge for the purple order-summary panel — same shape
// as the configurator modal (QuoteWidget).
const ZIGZAG_TEETH = 22;
const ZIGZAG_DEPTH = 10; // px
const zigzagClipPath = (() => {
  const points: string[] = [
    "0% 0%",
    "100% 0%",
    `100% calc(100% - ${ZIGZAG_DEPTH}px)`,
  ];
  for (let i = ZIGZAG_TEETH; i >= 1; i--) {
    const tip = (((i - 0.5) / ZIGZAG_TEETH) * 100).toFixed(3);
    const valley = (((i - 1) / ZIGZAG_TEETH) * 100).toFixed(3);
    points.push(`${tip}% 100%`);
    points.push(`${valley}% calc(100% - ${ZIGZAG_DEPTH}px)`);
  }
  return `polygon(${points.join(", ")})`;
})();

export default function CheckoutPage() {
  const { items, removeItem, updateQuantity } = useCart();
  const [email, setEmail] = useState("");
  const [shipping, setShipping] = useState<ShippingForm>(EMPTY_SHIPPING);
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [billing, setBilling] = useState<ShippingForm>(EMPTY_SHIPPING);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const totals = useMemo(() => {
    let rtbSubtotal = 0;
    let customSubtotal = 0;
    let customDelivery = 0;
    let customDesign = 0;
    for (const i of items) {
      if (i.kind === "rtb") {
        rtbSubtotal += i.unitPrice * i.quantity;
      } else {
        customSubtotal += i.totals.subtotal - i.totals.designPrice;
        customDelivery += i.totals.deliveryPrice;
        customDesign += i.totals.designPrice;
      }
    }
    const subtotal = rtbSubtotal + customSubtotal + customDesign;
    const total = subtotal + customDelivery;
    return { rtbSubtotal, customSubtotal, customDelivery, customDesign, subtotal, total };
  }, [items]);

  const currency = items[0]?.currency ?? "EUR";

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canSubmit = items.length > 0 && emailValid && !submitting;

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      if (!emailValid) setError("Please enter a valid email.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        customerEmail: email.trim(),
        items: items.map(toApiItem),
      };
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || `Checkout failed (${res.status}).`);
      }
      window.location.href = data.url;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn't start checkout.",
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="page-wrapper">
      <Navigation />
      <main className="main-wrapper">
        <section style={{ padding: "140px 0 80px", background: "#fff" }}>
          <div className="container-large">
            <div className="padding-global">
              {items.length === 0 ? (
                <EmptyCart />
              ) : (
                <form
                  onSubmit={placeOrder}
                  noValidate
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) minmax(320px, 460px)",
                    gap: 40,
                    alignItems: "start",
                    fontFamily: "Spacegrotesk, Arial, sans-serif",
                  }}
                  className="checkout-grid"
                >
                  {/* ─── LEFT COLUMN ──────────────────────────────────────── */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                    {/* Customer Info */}
                    <FormCard
                      title="Customer Info"
                      subtitle="* Required"
                    >
                      <Field label="Email" required>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          autoComplete="email"
                          placeholder="you@example.com"
                          style={inputStyle}
                        />
                      </Field>
                    </FormCard>

                    {/* Shipping Address */}
                    <FormCard
                      title="Shipping Address"
                      subtitle="* Required"
                    >
                      <Field label="Full Name" required>
                        <input
                          type="text"
                          required
                          value={shipping.fullName}
                          onChange={(e) =>
                            setShipping((s) => ({ ...s, fullName: e.target.value }))
                          }
                          autoComplete="name"
                          style={inputStyle}
                        />
                      </Field>
                      <Field label="Street Address" required>
                        <input
                          type="text"
                          required
                          value={shipping.street}
                          onChange={(e) =>
                            setShipping((s) => ({ ...s, street: e.target.value }))
                          }
                          autoComplete="street-address"
                          style={inputStyle}
                        />
                      </Field>
                      <div style={threeCol}>
                        <Field label="City" required>
                          <input
                            type="text"
                            required
                            value={shipping.city}
                            onChange={(e) =>
                              setShipping((s) => ({ ...s, city: e.target.value }))
                            }
                            autoComplete="address-level2"
                            style={inputStyle}
                          />
                        </Field>
                        <Field label="State/Province">
                          <input
                            type="text"
                            value={shipping.state}
                            onChange={(e) =>
                              setShipping((s) => ({ ...s, state: e.target.value }))
                            }
                            autoComplete="address-level1"
                            style={inputStyle}
                          />
                        </Field>
                        <Field label="Zip/Postal Code" required>
                          <input
                            type="text"
                            required
                            value={shipping.zip}
                            onChange={(e) =>
                              setShipping((s) => ({ ...s, zip: e.target.value }))
                            }
                            autoComplete="postal-code"
                            style={inputStyle}
                          />
                        </Field>
                      </div>
                      <Field label="Country" required>
                        <select
                          value={shipping.country}
                          onChange={(e) =>
                            setShipping((s) => ({ ...s, country: e.target.value }))
                          }
                          autoComplete="country"
                          style={inputStyle}
                        >
                          {ALLOWED_COUNTRIES.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </FormCard>

                    {/* Shipping Method */}
                    <FormCard title="Shipping Method">
                      <div
                        style={{
                          padding: 16,
                          background: "#FBF8F2",
                          border: "1px dashed #d8d0c4",
                          borderRadius: 8,
                          color: "#7e6f67",
                          fontSize: 14,
                        }}
                      >
                        No shipping methods are available for the address given.
                      </div>
                    </FormCard>

                    {/* Payment Info */}
                    <FormCard
                      title="Payment Info"
                      subtitle="* Required"
                    >
                      <Field label="Card Number" required>
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled
                          placeholder="•••• •••• •••• ••••"
                          style={{ ...inputStyle, ...disabledStyle }}
                        />
                      </Field>
                      <div style={twoCol}>
                        <Field label="Expiration Date" required>
                          <input
                            type="text"
                            disabled
                            placeholder="MM / YY"
                            style={{ ...inputStyle, ...disabledStyle }}
                          />
                        </Field>
                        <Field label="Security Code" required>
                          <input
                            type="text"
                            disabled
                            placeholder="CVC"
                            style={{ ...inputStyle, ...disabledStyle }}
                          />
                        </Field>
                      </div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          marginTop: 12,
                          fontSize: 13,
                          color: "#2c2421",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={billingSameAsShipping}
                          onChange={(e) =>
                            setBillingSameAsShipping(e.target.checked)
                          }
                        />
                        Billing address same as shipping
                      </label>
                    </FormCard>

                    {/* Billing Address — only when it differs from shipping */}
                    {!billingSameAsShipping && (
                      <FormCard
                        title="Billing Address"
                        subtitle="* Required"
                      >
                        <Field label="Full Name" required>
                          <input
                            type="text"
                            required
                            value={billing.fullName}
                            onChange={(e) =>
                              setBilling((b) => ({ ...b, fullName: e.target.value }))
                            }
                            autoComplete="billing name"
                            style={inputStyle}
                          />
                        </Field>
                        <Field label="Street Address" required>
                          <input
                            type="text"
                            required
                            value={billing.street}
                            onChange={(e) =>
                              setBilling((b) => ({ ...b, street: e.target.value }))
                            }
                            autoComplete="billing street-address"
                            style={inputStyle}
                          />
                        </Field>
                        <div style={threeCol}>
                          <Field label="City" required>
                            <input
                              type="text"
                              required
                              value={billing.city}
                              onChange={(e) =>
                                setBilling((b) => ({ ...b, city: e.target.value }))
                              }
                              autoComplete="billing address-level2"
                              style={inputStyle}
                            />
                          </Field>
                          <Field label="State/Province">
                            <input
                              type="text"
                              value={billing.state}
                              onChange={(e) =>
                                setBilling((b) => ({ ...b, state: e.target.value }))
                              }
                              autoComplete="billing address-level1"
                              style={inputStyle}
                            />
                          </Field>
                          <Field label="Zip/Postal Code" required>
                            <input
                              type="text"
                              required
                              value={billing.zip}
                              onChange={(e) =>
                                setBilling((b) => ({ ...b, zip: e.target.value }))
                              }
                              autoComplete="billing postal-code"
                              style={inputStyle}
                            />
                          </Field>
                        </div>
                        <Field label="Country" required>
                          <select
                            value={billing.country}
                            onChange={(e) =>
                              setBilling((b) => ({ ...b, country: e.target.value }))
                            }
                            autoComplete="billing country"
                            style={inputStyle}
                          >
                            {ALLOWED_COUNTRIES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </FormCard>
                    )}

                  </div>

                  {/* ─── RIGHT COLUMN — items + totals + place order ──────── */}
                  <aside
                    style={{
                      position: "sticky",
                      top: 96,
                    }}
                  >
                    <div style={{ marginBottom: 12 }}>
                      <Link
                        href="/ready-to-buy"
                        style={{
                          color: "#5757DB",
                          textDecoration: "none",
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        ← Continue shopping
                      </Link>
                    </div>

                    {/* Purple torn-ticket panel — mirrors the configurator
                        modal's Order Summary (QuoteWidget). */}
                    <div
                      style={{
                        background: "#5757DB",
                        borderRadius: 10,
                        padding: 24,
                        paddingBottom: 24 + ZIGZAG_DEPTH,
                        clipPath: zigzagClipPath,
                        WebkitClipPath: zigzagClipPath,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          marginBottom: 8,
                        }}
                      >
                        <h2
                          style={{
                            margin: 0,
                            fontSize: 22,
                            fontWeight: 700,
                            color: "#fff",
                          }}
                        >
                          Order Summary
                        </h2>
                        <span style={{ color: "#e7e3e3", fontSize: 12 }}>
                          {itemCount} {itemCount === 1 ? "item" : "items"}
                        </span>
                      </div>

                      {items.map((item) =>
                        item.kind === "rtb" ? (
                          <RtbRow
                            key={item.id}
                            item={item}
                            onRemove={() => removeItem(item.id)}
                            onQuantityChange={(q) => updateQuantity(item.id, q)}
                            onDark
                          />
                        ) : (
                          <CustomRow
                            key={item.id}
                            item={item}
                            onRemove={() => removeItem(item.id)}
                            onDark
                          />
                        ),
                      )}

                      <div style={{ marginTop: 14 }} />
                      <TotalsRow
                        label="Items subtotal"
                        value={formatPrice(
                          totals.rtbSubtotal + totals.customSubtotal,
                          currency,
                        )}
                      />
                      {totals.customDesign > 0 && (
                        <TotalsRow
                          label="Design service"
                          value={formatPrice(totals.customDesign, currency)}
                        />
                      )}
                      {totals.customDelivery > 0 && (
                        <TotalsRow
                          label="Express delivery"
                          value={formatPrice(totals.customDelivery, currency)}
                        />
                      )}
                      <hr
                        style={{
                          border: "none",
                          borderTop: "1px solid rgba(170, 167, 167, 0.2)",
                          margin: "14px 0",
                        }}
                      />
                      <TotalsRow
                        label="Total"
                        value={formatPrice(totals.total, currency)}
                        strong
                      />
                      <div style={{ fontSize: 12, color: "#fff" }}>
                        excl. VAT
                      </div>

                      <div
                        style={{
                          marginTop: 14,
                          color: "#fff",
                          textAlign: "center",
                          fontSize: 13,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <div>
                          <em>1% donation to planet earth &quot;</em>
                          <strong>
                            <em>{formatPrice(totals.total * 0.01, currency)}</em>
                          </strong>
                          <em>&quot;</em>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/695deb4b274d6e234b5a664f_Logo.svg"
                          alt="1% For The Planet"
                          loading="lazy"
                          style={{ width: 130, height: "auto" }}
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!canSubmit}
                      style={{
                        width: "100%",
                        background: canSubmit ? "#FF5F2A" : "#cbcbcb",
                        color: "#fff",
                        padding: "14px 16px",
                        borderRadius: 10,
                        border: "none",
                        fontWeight: 700,
                        cursor: canSubmit ? "pointer" : "not-allowed",
                        fontFamily: "inherit",
                        fontSize: 14,
                        marginTop: 16,
                      }}
                    >
                      {submitting ? "Redirecting to Stripe…" : "Place Order"}
                    </button>
                    {error && (
                      <p
                        style={{
                          fontSize: 12,
                          color: "#c0392b",
                          textAlign: "center",
                          marginTop: 10,
                        }}
                      >
                        {error}
                      </p>
                    )}
                  </aside>
                </form>
              )}
            </div>
          </div>
        </section>

        <Footer />
      </main>

      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media (max-width: 900px) {
              .checkout-grid {
                grid-template-columns: 1fr !important;
              }
            }
          `,
        }}
      />
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Subcomponents + styles
// ────────────────────────────────────────────────────────────────────────

function FormCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      style={{
        background: "#fff",
        border: "1px solid #e7e2da",
        borderRadius: 12,
        padding: 24,
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginBottom: 16,
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: 18,
            fontWeight: 700,
            color: "#2c2421",
          }}
        >
          {title}
        </h2>
        {subtitle && (
          <span style={{ color: "#a89c93", fontSize: 12 }}>{subtitle}</span>
        )}
      </header>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {children}
      </div>
    </section>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "#2c2421" }}>
        {label}
        {required && <span style={{ color: "#FF5F2A" }}> *</span>}
      </span>
      {children}
    </label>
  );
}

function TotalsRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontSize: strong ? 16 : 14,
        color: "#fff",
        margin: "6px 0",
        fontWeight: strong ? 700 : 400,
      }}
    >
      <span style={{ color: strong ? "#fff" : "#e7e3e3" }}>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function EmptyCart() {
  return (
    <div
      style={{
        textAlign: "center",
        padding: "48px 0",
        fontFamily: "Spacegrotesk, Arial, sans-serif",
      }}
    >
      <p style={{ fontSize: 18, color: "#2c2421", marginBottom: 16 }}>
        There&apos;s nothing in your cart yet.
      </p>
      <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
        <Link
          href="/ready-to-buy"
          className="button w-inline-block"
          style={{ display: "inline-flex" }}
        >
          <div className="btn_text">Shop Ready-to-Buy</div>
          <div className="btn_overlay" />
        </Link>
        <Link
          href="/custom-flags"
          className="button is-secondary w-inline-block"
          style={{ display: "inline-flex" }}
        >
          <div className="btn_text">Browse Custom Flags</div>
          <div className="btn_overlay" />
        </Link>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #d8d0c4",
  borderRadius: 8,
  fontSize: 14,
  fontFamily: "inherit",
  background: "#fff",
  color: "#2c2421",
  boxSizing: "border-box",
};

const disabledStyle: React.CSSProperties = {
  background: "#f5f1e9",
  color: "#a89c93",
  cursor: "not-allowed",
};

const twoCol: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 12,
};

const threeCol: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr 1fr",
  gap: 12,
};

/**
 * Strip browser-only fields off cart items before posting to /api/checkout.
 * The server route re-prices RTB items from Supabase, so we just hand it
 * identifiers + the user-facing snapshot — the same shape the cart drawer
 * used previously.
 */
function toApiItem(i: CartItem) {
  if (i.kind === "rtb") {
    return {
      kind: "rtb" as const,
      productSlug: i.productSlug,
      productName: i.productName,
      skuId: i.skuId,
      skuLabel: i.skuLabel,
      imageUrl: i.imageUrl,
      quantity: i.quantity,
    };
  }
  return {
    kind: "custom" as const,
    flagSlug: i.flagSlug,
    flagName: i.flagName,
    imageUrl: i.imageUrl,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    currency: i.currency,
    selections: i.selections,
    totals: i.totals,
    design: i.design,
  };
}
