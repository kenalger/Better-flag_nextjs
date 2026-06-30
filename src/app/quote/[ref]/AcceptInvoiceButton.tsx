"use client";

import { useState } from "react";

/**
 * "Accept & receive invoice" on the customer quotation page (Phase 4.3). Hits
 * /api/quote/[ref]/accept, which converts the quote into a payable invoice
 * (status `invoiced`, due +14d), emails the invoice PDF, and redirects to the
 * confirmation page. The secondary alternative to paying now.
 */
export default function AcceptInvoiceButton({
  reference,
}: {
  reference: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/quote/${reference}/accept`, {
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
      setError(err instanceof Error ? err.message : "Couldn't accept the quote.");
      setSubmitting(false);
    }
  };

  return (
    <div style={{ marginTop: 10 }}>
      <button
        type="button"
        onClick={accept}
        disabled={submitting}
        style={{
          width: "100%",
          background: "#fff",
          color: "#5757DB",
          padding: "13px 20px",
          border: "1px solid #5757DB",
          borderRadius: 10,
          fontWeight: 700,
          fontSize: 14,
          cursor: submitting ? "not-allowed" : "pointer",
          fontFamily: "inherit",
          opacity: submitting ? 0.6 : 1,
        }}
      >
        {submitting
          ? "Issuing invoice…"
          : "Accept & receive invoice (pay in 14 days)"}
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
