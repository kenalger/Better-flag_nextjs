"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { CustomRow, RtbRow } from "@/components/CartLineItems";
import { useCart, cartTotalGrams, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/shop";
import { formatWeight } from "@/lib/format-weight";
import { ALLOWED_COUNTRIES, zoneFor } from "@/lib/shipping-zones";
import {
  quoteShipping,
  formatShippingValue,
  shippingRowLabel,
} from "@/lib/shipping-rates";
import { resolveTax, vatLabelFromBp } from "@/lib/tax-resolver";
import { ORDER_FEE_EUR } from "@/lib/pricing-modules";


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
  // `showErrors` flips true on the first submit attempt so every unmet
  // requirement lights up at once; `touched` surfaces a field's error as soon
  // as the user leaves it, even before they try to submit.
  const [showErrors, setShowErrors] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const markTouched = (name: string) =>
    setTouched((t) => (t[name] ? t : { ...t, [name]: true }));

  // ----- B2B / adaptive checkout (spec §1–§4) -----
  const [isBusiness, setIsBusiness] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [vatNumber, setVatNumber] = useState("");
  // VIES validation status for the entered VAT number (advisory UX — the server
  // re-validates before it ever applies reverse charge).
  const [vatStatus, setVatStatus] = useState<{
    state: "idle" | "checking" | "valid" | "invalid" | "unavailable";
    name?: string | null;
  }>({ state: "idle" });
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [dduAccepted, setDduAccepted] = useState(false);
  const [payByInvoice, setPayByInvoice] = useState(false);

  // Validate the VAT number via VIES (step 1.5) on blur. Never blocks checkout —
  // an unreachable VIES is reported as "couldn't check", not "invalid".
  const checkVat = async () => {
    const v = vatNumber.trim();
    if (!v) {
      setVatStatus({ state: "idle" });
      return;
    }
    setVatStatus({ state: "checking" });
    try {
      const res = await fetch("/api/vat/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vatNumber: v }),
      });
      const d = (await res.json()) as {
        valid?: boolean;
        serviceAvailable?: boolean;
        name?: string | null;
      };
      if (d.valid) setVatStatus({ state: "valid", name: d.name ?? null });
      else if (d.serviceAvailable === false) setVatStatus({ state: "unavailable" });
      else setVatStatus({ state: "invalid" });
    } catch {
      setVatStatus({ state: "unavailable" });
    }
  };

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  // Cart weight + zone-aware shipping quote. Both update live when the
  // user changes the Country select (locked Decision #6 in
  // skills/weightAndShipping.md).
  const cartGrams = useMemo(() => cartTotalGrams(items), [items]);
  const hasUnknownWeight = useMemo(
    () => items.some((i) => i.weightGrams == null && i.quantity > 0),
    [items],
  );
  const shippingQuote = useMemo(
    () => quoteShipping(cartGrams, zoneFor(shipping.country)),
    [cartGrams, shipping.country],
  );
  const shippingPrice =
    shippingQuote.kind === "fixed" ? shippingQuote.eur : 0;
  const isManualQuote = shippingQuote.kind === "manual";

  const totals = useMemo(() => {
    let rtbSubtotal = 0;
    let customSubtotal = 0;
    let customDelivery = 0;
    let customDesign = 0;
    let hasCustom = false;
    for (const i of items) {
      if (i.kind === "rtb") {
        rtbSubtotal += i.unitPrice * i.quantity;
      } else {
        hasCustom = true;
        customSubtotal += i.totals.subtotal - i.totals.designPrice;
        customDelivery += i.totals.deliveryPrice;
        customDesign += i.totals.designPrice;
      }
    }
    // Flat order-costs fee (spec §18) — once per order, only when the cart has
    // ≥1 custom line. Display-only: the server (/api/checkout) adds it
    // authoritatively from `hasCustom`; we mirror it here so the shown total,
    // VAT base, and 1% donation match exactly what is charged.
    const orderFee = hasCustom ? ORDER_FEE_EUR : 0;
    const subtotal = rtbSubtotal + customSubtotal + customDesign;
    const total = subtotal + customDelivery + orderFee + shippingPrice;
    return {
      rtbSubtotal,
      customSubtotal,
      customDelivery,
      customDesign,
      orderFee,
      subtotal,
      total,
    };
  }, [items, shippingPrice]);

  const currency = items[0]?.currency ?? "EUR";

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  // ----- VAT view (step 2.3) — DISPLAY only, flag-gated. Uses the SAME resolver
  // the server charges with, so the shown VAT can't diverge from the charge. ---
  const vatValidated = vatStatus.state === "valid";
  const vatCountry =
    isBusiness && !billingSameAsShipping ? billing.country : shipping.country;
  const vatView = useMemo(
    () =>
      resolveTax({
        isBusiness,
        buyerCountry: vatCountry,
        vatNumber: vatNumber.trim() || null,
        vatValidated,
        subtotalExclVatCents: Math.round(totals.total * 100),
      }),
    [isBusiness, vatCountry, vatNumber, vatValidated, totals.total],
  );

  // ----- Submit gating (spec §4): payment terms required; DDU ack also required
  // for rest-of-world. A business order also needs a company name. -----
  const needsDdu = zoneFor(shipping.country) === 3;
  const termsOk = termsAccepted && (!needsDdu || dduAccepted);
  const businessOk = !isBusiness || companyName.trim().length > 0;
  // Cart Interceptor (PDF "Cart Interceptor Logic"): in invoice mode the submit
  // button stays active — it just routes to /api/checkout/request-quote.
  const canSubmit =
    items.length > 0 && emailValid && termsOk && businessOk && !submitting;

  // ----- Field-level validation (Phase 4) -----------------------------------
  // A required text field is invalid when blank; email is invalid when it
  // fails the format check. Each message only shows once the field is touched
  // or a submit has been attempted, so the form isn't red on first render.
  const requiredText = (v: string) => v.trim().length === 0;
  const fieldErrors: Record<string, string | undefined> = {
    email: !emailValid
      ? email.trim().length === 0
        ? "Enter your email address."
        : "Enter a valid email address."
      : undefined,
    shipFullName: requiredText(shipping.fullName)
      ? "Enter the recipient's full name."
      : undefined,
    shipStreet: requiredText(shipping.street)
      ? "Enter the street address."
      : undefined,
    shipCity: requiredText(shipping.city) ? "Enter the city." : undefined,
    shipZip: requiredText(shipping.zip)
      ? "Enter the ZIP / postal code."
      : undefined,
    companyName:
      isBusiness && requiredText(companyName)
        ? "Enter the company name."
        : undefined,
  };
  const showFieldError = (name: keyof typeof fieldErrors) =>
    (showErrors || touched[name]) && fieldErrors[name]
      ? fieldErrors[name]
      : undefined;

  // Outstanding-requirements checklist shown above the submit button — only
  // the unmet items appear, so completing each one makes its line disappear.
  const outstanding: string[] = [];
  if (items.length === 0) outstanding.push("Add at least one item to your cart");
  if (!emailValid) outstanding.push("Enter a valid email address");
  if (requiredText(shipping.fullName)) outstanding.push("Add the shipping full name");
  if (requiredText(shipping.street)) outstanding.push("Add the shipping street address");
  if (requiredText(shipping.city)) outstanding.push("Add the shipping city");
  if (requiredText(shipping.zip)) outstanding.push("Add the shipping ZIP / postal code");
  if (isBusiness && requiredText(companyName))
    outstanding.push("Add your company name");
  if (!termsAccepted) outstanding.push("Accept the payment terms");
  if (needsDdu && !dduAccepted)
    outstanding.push("Acknowledge the DDU import-duties notice");

  // Shared checkout payload (spec §1–§4). The server re-validates the VAT number
  // via VIES before applying reverse charge — `vatValidated` here is advisory.
  const buildPayload = (payByInvoiceChoice: boolean) => ({
    customerEmail: email.trim(),
    shippingAddress: shipping,
    items: items.map(toApiItem),
    isBusiness,
    companyName: isBusiness ? companyName.trim() || null : null,
    vatNumber: isBusiness ? vatNumber.trim() || null : null,
    vatValidated,
    billingAddress: isBusiness && !billingSameAsShipping ? billing : null,
    termsAcceptedAt: new Date().toISOString(),
    dduAcknowledged: needsDdu ? dduAccepted : undefined,
    payByInvoice: payByInvoiceChoice,
  });

  // All three checkout paths return a redirect URL that we send the browser to:
  //  · Cart Interceptor (manual quote) → /api/checkout/request-quote
  //  · Pay by invoice                  → /api/checkout (returns /order/invoiced)
  //  · Pay now                         → /api/checkout (returns the hosted
  //    Stripe Checkout Session URL; card details are entered on Stripe's page,
  //    so no publishable key is needed in the browser).
  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      // Surface every unmet requirement + highlight the missing fields instead
      // of failing silently on a dead button.
      setShowErrors(true);
      setError(null);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const endpoint = isManualQuote
        ? "/api/checkout/request-quote"
        : "/api/checkout";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(payByInvoice)),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(
          data.error ||
            (isManualQuote
              ? `Quote request failed (${res.status}).`
              : `Checkout failed (${res.status}).`),
        );
      }
      window.location.href = data.url;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isManualQuote
            ? "Couldn't submit quote request."
            : "Couldn't start checkout.",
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
                      <Field label="Email" required error={showFieldError("email")}>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          onBlur={() => markTouched("email")}
                          autoComplete="email"
                          placeholder="you@example.com"
                          style={{
                            ...inputStyle,
                            ...(showFieldError("email") ? errorInputStyle : null),
                          }}
                        />
                      </Field>
                    </FormCard>

                    {/* Order as a business (spec §1) — progressive disclosure:
                        the VAT + invoice-address fields appear only when ON. */}
                    <FormCard title="Order as a business">
                      <label style={toggleRowStyle}>
                        <input
                          type="checkbox"
                          checked={isBusiness}
                          onChange={(e) => setIsBusiness(e.target.checked)}
                        />
                        <span>
                          I&apos;m ordering as a business
                          <span style={toggleHintStyle}>
                            Adds a VAT number + invoice address; prices show
                            ex-VAT.
                          </span>
                        </span>
                      </label>
                      {isBusiness && (
                        <>
                          <Field
                            label="Company Name"
                            required
                            error={showFieldError("companyName")}
                          >
                            <input
                              type="text"
                              required
                              value={companyName}
                              onChange={(e) => setCompanyName(e.target.value)}
                              onBlur={() => markTouched("companyName")}
                              autoComplete="organization"
                              style={{
                                ...inputStyle,
                                ...(showFieldError("companyName")
                                  ? errorInputStyle
                                  : null),
                              }}
                            />
                          </Field>
                          <Field label="VAT / Tax Number">
                            <input
                              type="text"
                              value={vatNumber}
                              onChange={(e) => {
                                setVatNumber(e.target.value);
                                setVatStatus({ state: "idle" });
                              }}
                              onBlur={checkVat}
                              placeholder="e.g. NL862032763B01"
                              style={inputStyle}
                            />
                          </Field>
                          <VatStatusNote status={vatStatus} />
                          {companyName.trim().length > 0 && (
                            <label style={toggleRowStyle}>
                              <input
                                type="checkbox"
                                checked={billingSameAsShipping}
                                onChange={(e) =>
                                  setBillingSameAsShipping(e.target.checked)
                                }
                              />
                              <span>Invoice address same as delivery address</span>
                            </label>
                          )}
                        </>
                      )}
                    </FormCard>

                    {/* Shipping Address */}
                    <FormCard
                      title="Shipping Address"
                      subtitle="* Required"
                    >
                      <Field
                        label="Full Name"
                        required
                        error={showFieldError("shipFullName")}
                      >
                        <input
                          type="text"
                          required
                          value={shipping.fullName}
                          onChange={(e) =>
                            setShipping((s) => ({ ...s, fullName: e.target.value }))
                          }
                          onBlur={() => markTouched("shipFullName")}
                          autoComplete="name"
                          style={{
                            ...inputStyle,
                            ...(showFieldError("shipFullName")
                              ? errorInputStyle
                              : null),
                          }}
                        />
                      </Field>
                      <Field
                        label="Street Address"
                        required
                        error={showFieldError("shipStreet")}
                      >
                        <input
                          type="text"
                          required
                          value={shipping.street}
                          onChange={(e) =>
                            setShipping((s) => ({ ...s, street: e.target.value }))
                          }
                          onBlur={() => markTouched("shipStreet")}
                          autoComplete="street-address"
                          style={{
                            ...inputStyle,
                            ...(showFieldError("shipStreet")
                              ? errorInputStyle
                              : null),
                          }}
                        />
                      </Field>
                      <div style={threeCol}>
                        <Field
                          label="City"
                          required
                          error={showFieldError("shipCity")}
                        >
                          <input
                            type="text"
                            required
                            value={shipping.city}
                            onChange={(e) =>
                              setShipping((s) => ({ ...s, city: e.target.value }))
                            }
                            onBlur={() => markTouched("shipCity")}
                            autoComplete="address-level2"
                            style={{
                              ...inputStyle,
                              ...(showFieldError("shipCity")
                                ? errorInputStyle
                                : null),
                            }}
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
                        <Field
                          label="Zip/Postal Code"
                          required
                          error={showFieldError("shipZip")}
                        >
                          <input
                            type="text"
                            required
                            value={shipping.zip}
                            onChange={(e) =>
                              setShipping((s) => ({ ...s, zip: e.target.value }))
                            }
                            onBlur={() => markTouched("shipZip")}
                            autoComplete="postal-code"
                            style={{
                              ...inputStyle,
                              ...(showFieldError("shipZip")
                                ? errorInputStyle
                                : null),
                            }}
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
                      {/* Billing address toggle — for non-business orders.
                          Business orders use the "Invoice address" flow under
                          the "Order as a business" section instead. UI-only
                          (Stripe captures the real billing address on its
                          payment step); reuses billing/billingSameAsShipping. */}
                      {!isBusiness && (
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
                      )}
                    </FormCard>

                    {/* Billing Address — non-business order with a separate
                        billing address. */}
                    {!isBusiness && !billingSameAsShipping && (
                      <FormCard title="Billing Address" subtitle="* Required">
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

                    {/* Shipping Method — live rate calculated from cart
                        weight × destination zone. Source of truth for the
                        rate display is the purple Order Summary panel; this
                        card just confirms what the user is being charged. */}
                    <FormCard title="Shipping Method">
                      <div
                        style={{
                          padding: 16,
                          background: "#FBF8F2",
                          border: "1px solid #e7e2da",
                          borderRadius: 8,
                          color: "#2c2421",
                          fontSize: 14,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          gap: 12,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {shippingRowLabel(shippingQuote)}
                          </div>
                          <div style={{ color: "#7e6f67", fontSize: 12, marginTop: 2 }}>
                            Cart weight:{" "}
                            {cartGrams > 0 ? formatWeight(cartGrams) : "0 g"}
                            {" · "}Bracket: {shippingQuote.bracket?.label ?? "—"}
                          </div>
                        </div>
                        <div style={{ fontWeight: 700 }}>
                          {formatShippingValue(shippingQuote, currency)}
                        </div>
                      </div>
                    </FormCard>

                    {/* Payment Info — swapped for an Invoice Payment notice
                        when the Cart Interceptor triggers. PDF mandates that
                        all instant-payment gateways (Apple Pay / Google Pay
                        / Cards) be disabled in this state. */}
                    {isManualQuote ? (
                      <FormCard
                        title="Payment Info"
                        subtitle="Invoice mode"
                      >
                        <div
                          style={{
                            padding: 16,
                            background: "#F4F1FA",
                            border: "1px solid #d6cdee",
                            borderRadius: 8,
                            color: "#2c2421",
                            fontSize: 13,
                            lineHeight: 1.5,
                          }}
                        >
                          <strong style={{ display: "block", marginBottom: 6 }}>
                            Instant payment unavailable
                          </strong>
                          Apple Pay, Google Pay, and card payments are disabled
                          for this order. Our team will email a custom invoice
                          + Stripe payment link once the carrier rate is
                          calculated.
                        </div>
                      </FormCard>
                    ) : (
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
                      </FormCard>
                    )}

                    {/* Invoice Address — business order with a separate invoice
                        address (spec §3). */}
                    {isBusiness && !billingSameAsShipping && (
                      <FormCard
                        title="Invoice Address"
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

                    {/* Cart Interceptor banner (Zone 3 + >2 kg).
                        Instant-pay (Apple Pay / Google Pay / Cards) is
                        replaced by the Request Shipping Quote flow.
                        Empty quote/invoice screen lives at
                        /order/awaiting-quote — see PDF "Check out page →
                        Cart Interceptor Logic" + skills/cartInterceptor.md. */}
                    {isManualQuote && (
                      <div
                        role="alert"
                        style={{
                          background: "#FFF4E5",
                          border: "1px solid #F6C97A",
                          borderRadius: 10,
                          padding: 14,
                          marginBottom: 12,
                          color: "#7a4a00",
                          fontSize: 13,
                          lineHeight: 1.45,
                        }}
                      >
                        <strong>Invoice Payment / Request Quote mode.</strong>{" "}
                        Because your package is international and over
                        2&nbsp;kg, shipping costs must be calculated
                        manually. Instant payment (Apple Pay, Google Pay,
                        cards) is disabled for this order — submit the form
                        to request a custom invoice quote from the team.
                      </div>
                    )}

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
                      {totals.orderFee > 0 && (
                        <TotalsRow
                          label="Custom costs"
                          value={formatPrice(totals.orderFee, currency)}
                        />
                      )}
                      {/* Cart weight + Shipping rows from
                          skills/weightAndShipping.md Decisions #5 + #6. */}
                      <TotalsRow
                        label="Cart weight"
                        value={
                          cartGrams > 0
                            ? formatWeight(cartGrams)
                            : hasUnknownWeight
                              ? "0 g"
                              : "0 g"
                        }
                      />
                      {hasUnknownWeight && (
                        <div
                          style={{
                            fontSize: 11,
                            color: "rgba(255,255,255,0.7)",
                            marginTop: -2,
                            marginBottom: 6,
                          }}
                        >
                          Some items have unknown weight — shipping may be
                          re-quoted at fulfilment.
                        </div>
                      )}
                      <TotalsRow
                        label={shippingRowLabel(shippingQuote)}
                        value={formatShippingValue(shippingQuote, currency)}
                      />
                      <hr
                        style={{
                          border: "none",
                          borderTop: "1px solid rgba(170, 167, 167, 0.2)",
                          margin: "14px 0",
                        }}
                      />
                      {vatView.vatAmountCents > 0 && (
                        <TotalsRow
                          label={`VAT (${vatLabelFromBp(vatView.vatRateBp)})`}
                          value={formatPrice(
                            vatView.vatAmountCents / 100,
                            currency,
                          )}
                        />
                      )}
                      <TotalsRow
                        label="Total"
                        value={formatPrice(
                          vatView.totalInclVatCents / 100,
                          currency,
                        )}
                        strong
                      />
                      <div style={{ fontSize: 12, color: "#fff" }}>
                        {vatView.reverseCharge
                          ? "VAT reverse-charged (Art. 196 EU VAT Directive)"
                          : vatView.exported
                            ? "Export — 0% VAT · import duties payable by buyer (DDU)"
                            : "incl. VAT"}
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

                    {/* Payment method choice (Phase 4) — business orders only.
                        "Pay by invoice" creates an invoiced order (due +14d)
                        instead of going to Stripe pay-now. */}
                    {isBusiness && !isManualQuote && (
                      <div style={payChoiceStyle}>
                        <label style={payChoiceRow}>
                          <input
                            type="radio"
                            name="paymethod"
                            checked={!payByInvoice}
                            onChange={() => setPayByInvoice(false)}
                          />
                          <span>Pay now — card, Apple / Google Pay, iDEAL</span>
                        </label>
                        <label style={payChoiceRow}>
                          <input
                            type="radio"
                            name="paymethod"
                            checked={payByInvoice}
                            onChange={() => setPayByInvoice(true)}
                          />
                          <span>
                            Pay by invoice — due in 14 days
                            <span style={toggleHintStyle}>
                              We email the invoice (PDF) with a payment link +
                              IBAN.
                            </span>
                          </span>
                        </label>
                      </div>
                    )}

                    {/* Payment terms (spec §4) — required before placing the
                        order; DDU acknowledgement also required for RoW. The
                        timestamp is sent as `termsAcceptedAt`. */}
                    <div style={termsBoxStyle}>
                      <label style={termsRowStyle}>
                        <input
                          type="checkbox"
                          checked={termsAccepted}
                          onChange={(e) => setTermsAccepted(e.target.checked)}
                        />
                        <span>
                          I agree to the{" "}
                          <Link
                            href="/terms"
                            style={{ color: "#5757DB", fontWeight: 600 }}
                          >
                            payment terms
                          </Link>
                          .
                        </span>
                      </label>
                      {needsDdu && (
                        <label style={termsRowStyle}>
                          <input
                            type="checkbox"
                            checked={dduAccepted}
                            onChange={(e) => setDduAccepted(e.target.checked)}
                          />
                          <span>
                            I understand import duties, local taxes &amp; customs
                            clearance fees are my responsibility (DDU — Duty
                            Unpaid).
                          </span>
                        </label>
                      )}
                    </div>

                    {/* Outstanding-requirements checklist — explains exactly
                        what's still needed instead of a silently-disabled
                        button. Only unmet items show, so each one clears as
                        it's completed. */}
                    {outstanding.length > 0 && (
                      <div
                        aria-live="polite"
                        style={{
                          marginTop: 16,
                          padding: 14,
                          background: "#FBF8F2",
                          border: "1px solid #e7e2da",
                          borderRadius: 10,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: "#2c2421",
                            marginBottom: 8,
                          }}
                        >
                          To place your order:
                        </div>
                        <ul
                          style={{
                            margin: 0,
                            paddingLeft: 18,
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          }}
                        >
                          {outstanding.map((item) => (
                            <li
                              key={item}
                              style={{
                                fontSize: 12.5,
                                color: "#7e6f67",
                                lineHeight: 1.4,
                              }}
                            >
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Single submit button for all three paths. Pay-now
                        redirects to the hosted Stripe Checkout page (spec §5) —
                        card details are collected there, so nothing sensitive
                        (and no publishable key) lives in the browser. Kept
                        clickable when requirements are unmet so a submit attempt
                        surfaces the checklist + field errors (see placeOrder). */}
                    <button
                      type="submit"
                      disabled={submitting}
                      aria-disabled={!canSubmit}
                      style={{
                        width: "100%",
                        background: canSubmit
                          ? isManualQuote || payByInvoice
                            ? "#5757DB"
                            : "#FF5F2A"
                          : "#cbcbcb",
                        color: "#fff",
                        padding: "14px 16px",
                        borderRadius: 10,
                        border: "none",
                        fontWeight: 700,
                        cursor: submitting ? "not-allowed" : "pointer",
                        fontFamily: "inherit",
                        fontSize: 14,
                        marginTop: 16,
                      }}
                    >
                      {submitting
                        ? isManualQuote
                          ? "Submitting quote request…"
                          : payByInvoice
                            ? "Creating invoice…"
                            : "Redirecting to payment…"
                        : isManualQuote
                          ? "Request Shipping Quote"
                          : payByInvoice
                            ? "Place order — pay by invoice"
                            : "Continue to payment"}
                    </button>
                    {!isManualQuote && !payByInvoice && (
                      <p
                        style={{
                          fontSize: 12,
                          color: "#7e6f67",
                          textAlign: "center",
                          marginTop: 8,
                          lineHeight: 1.4,
                        }}
                      >
                        You&apos;ll enter your card details securely on the next
                        step — payment is handled by Stripe.
                      </p>
                    )}
                    {error && (
                      <p
                        role="alert"
                        aria-live="polite"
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
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "#2c2421" }}>
        {label}
        {required && <span style={{ color: "#FF5F2A" }}> *</span>}
      </span>
      {children}
      {error && (
        <span style={{ fontSize: 11.5, color: "#c0392b", lineHeight: 1.3 }}>
          {error}
        </span>
      )}
    </label>
  );
}

const errorInputStyle: React.CSSProperties = {
  borderColor: "#c0392b",
  boxShadow: "0 0 0 1px #c0392b",
};

function VatStatusNote({
  status,
}: {
  status: {
    state: "idle" | "checking" | "valid" | "invalid" | "unavailable";
    name?: string | null;
  };
}) {
  if (status.state === "idle") return null;
  const map = {
    checking: { color: "#7e6f67", text: "Checking VAT number…" },
    valid: {
      color: "#2e7d32",
      text: status.name
        ? `VAT number valid — ${status.name}`
        : "VAT number valid.",
    },
    invalid: {
      color: "#c0392b",
      text: "VAT number not valid — VAT will be charged.",
    },
    unavailable: {
      color: "#a06a00",
      text: "Couldn't verify right now — you can still order; VAT is charged unless the number is verified.",
    },
  } as const;
  const s = map[status.state];
  return (
    <div style={{ fontSize: 12, color: s.color, marginTop: -4, lineHeight: 1.4 }}>
      {s.text}
    </div>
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

const toggleRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: 10,
  fontSize: 14,
  fontWeight: 600,
  color: "#2c2421",
  cursor: "pointer",
  lineHeight: 1.4,
};

const toggleHintStyle: React.CSSProperties = {
  display: "block",
  color: "#7e6f67",
  fontSize: 12,
  fontWeight: 400,
  marginTop: 2,
};

const termsBoxStyle: React.CSSProperties = {
  marginTop: 14,
  display: "flex",
  flexDirection: "column",
  gap: 10,
};

const termsRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: 8,
  fontSize: 12.5,
  color: "#2c2421",
  lineHeight: 1.45,
  cursor: "pointer",
};

const payChoiceStyle: React.CSSProperties = {
  marginTop: 12,
  display: "flex",
  flexDirection: "column",
  gap: 10,
  padding: 14,
  background: "#F4F1FA",
  border: "1px solid #d6cdee",
  borderRadius: 10,
};

const payChoiceRow: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: 10,
  fontSize: 13.5,
  fontWeight: 600,
  color: "#2c2421",
  lineHeight: 1.4,
  cursor: "pointer",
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
    catalogSku: i.catalogSku ?? null,
    weightGrams: i.weightGrams ?? null,
  };
}
