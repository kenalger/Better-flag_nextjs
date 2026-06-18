"use client";

import { useState } from "react";

/**
 * Pay Now button on the customer quotation page. Hits
 * /api/quote/[ref]/pay to mint a fresh Stripe Checkout Session
 * (single line for the quoted total) and redirects the browser.
 */
export default function PayNowButton({
  reference,
  totalCents,
}: {
  reference: string;
  totalCents: number;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/quote/${reference}/pay`, {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url)
        throw new Error(data.error || `Failed (${res.status})`);
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start payment.");
      setSubmitting(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={pay}
        disabled={submitting}
        style={{
          width: "100%",
          background: submitting ? "#cbcbcb" : "#FF5F2A",
          color: "#fff",
          padding: "14px 20px",
          border: "none",
          borderRadius: 10,
          fontWeight: 700,
          fontSize: 15,
          cursor: submitting ? "not-allowed" : "pointer",
          fontFamily: "inherit",
        }}
      >
        {submitting
          ? "Redirecting to Stripe…"
          : `Pay now — €${(totalCents / 100).toFixed(2)}`}
      </button>
      {error && (
        <p
          style={{
            marginTop: 10,
            fontSize: 12,
            color: "#9F2424",
            textAlign: "center",
          }}
        >
          {error}
        </p>
      )}
    </div>
  );
}
