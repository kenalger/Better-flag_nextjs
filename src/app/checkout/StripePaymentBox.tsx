"use client";

import { useEffect, useRef, useState } from "react";
import {
  loadStripe,
  type Stripe,
  type StripeElements,
  type StripePaymentElement,
} from "@stripe/stripe-js";

/**
 * Embedded Stripe **Payment Element** (Checkout & Payments spec §5) — one
 * integration that automatically shows the right methods per device + region
 * (cards everywhere, Apple Pay on Safari, Google Pay on Chrome/Android, iDEAL in
 * NL). Replaces the old hosted-Checkout redirect.
 *
 * Deferred-intent flow: the element is created with `mode: 'payment'` + the
 * amount; on pay we (1) `elements.submit()`, (2) ask the server to create the
 * PaymentIntent (via `createIntent`, which posts the full checkout payload), then
 * (3) `stripe.confirmPayment` with the returned client secret and a `return_url`
 * to /order/success.
 */

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
// loadStripe is safe to call once at module scope; returns a cached promise.
const stripePromise = PUBLISHABLE_KEY ? loadStripe(PUBLISHABLE_KEY) : null;

export default function StripePaymentBox({
  amountCents,
  currency,
  disabled,
  createIntent,
}: {
  amountCents: number;
  currency: string;
  /** True until the form (email/terms/etc.) is valid. */
  disabled: boolean;
  /** Posts the checkout payload, returns the PaymentIntent client secret +
   *  reference, or an error message. */
  createIntent: () => Promise<
    { clientSecret: string; reference: string } | { error: string }
  >;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stripeRef = useRef<Stripe | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const paymentElRef = useRef<StripePaymentElement | null>(null);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Init Stripe + mount the Payment Element once.
  useEffect(() => {
    let cancelled = false;
    if (!stripePromise) return;
    (async () => {
      const stripe = await stripePromise;
      if (cancelled || !stripe || !containerRef.current) return;
      stripeRef.current = stripe;
      const elements = stripe.elements({
        mode: "payment",
        amount: Math.max(amountCents, 50), // Stripe min; real amount set on confirm
        currency: currency.toLowerCase(),
      });
      elementsRef.current = elements;
      const paymentEl = elements.create("payment");
      paymentElRef.current = paymentEl;
      paymentEl.mount(containerRef.current);
      paymentEl.on("ready", () => !cancelled && setReady(true));
    })();
    return () => {
      cancelled = true;
      paymentElRef.current?.unmount();
      paymentElRef.current = null;
      elementsRef.current = null;
    };
    // Mount once; amount changes are pushed via the separate effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the element's amount in sync with the live cart total.
  useEffect(() => {
    elementsRef.current?.update({ amount: Math.max(amountCents, 50) });
  }, [amountCents]);

  const pay = async () => {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError(null);
    try {
      // Validate the entered payment details first.
      const { error: submitErr } = await elements.submit();
      if (submitErr) {
        setError(submitErr.message ?? "Please check your payment details.");
        setSubmitting(false);
        return;
      }
      // Create the PaymentIntent on the server (also persists the order).
      const res = await createIntent();
      if ("error" in res) {
        setError(res.error);
        setSubmitting(false);
        return;
      }
      const { error: confirmErr } = await stripe.confirmPayment({
        elements,
        clientSecret: res.clientSecret,
        confirmParams: {
          return_url: `${window.location.origin}/order/success?ref=${res.reference}`,
        },
      });
      // If we get here, confirmation failed (success redirects away).
      if (confirmErr) {
        setError(confirmErr.message ?? "Payment could not be completed.");
        setSubmitting(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed.");
      setSubmitting(false);
    }
  };

  if (!stripePromise) {
    return (
      <div
        style={{
          padding: 14,
          borderRadius: 10,
          background: "#FFF4E5",
          border: "1px solid #F6C97A",
          color: "#7a4a00",
          fontSize: 13,
        }}
      >
        Online payment isn&apos;t configured yet
        (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is missing).
      </div>
    );
  }

  return (
    <div>
      <div ref={containerRef} style={{ marginBottom: 14 }} />
      <button
        type="button"
        onClick={pay}
        disabled={disabled || submitting || !ready}
        style={{
          width: "100%",
          background: disabled || submitting || !ready ? "#cbcbcb" : "#FF5F2A",
          color: "#fff",
          padding: "14px 16px",
          borderRadius: 10,
          border: "none",
          fontWeight: 700,
          cursor: disabled || submitting || !ready ? "not-allowed" : "pointer",
          fontFamily: "inherit",
          fontSize: 14,
        }}
      >
        {submitting ? "Processing payment…" : "Pay now"}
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
    </div>
  );
}
