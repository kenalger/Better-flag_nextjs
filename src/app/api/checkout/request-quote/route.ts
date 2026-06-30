import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ALLOWED_COUNTRIES, zoneFor } from "@/lib/shipping-zones";
import { quoteShipping } from "@/lib/shipping-rates";
import { cartTotalGrams } from "@/lib/cart-weight";
import { type CartItem } from "@/lib/cart";
import { sendEmail } from "@/lib/email";
import { renderQuotationRequest, renderQuotationReceived } from "@/lib/email-templates";
import { buildQuotationPdf } from "@/lib/quotation";

/**
 * Cart Interceptor — Request Shipping Quote endpoint.
 *
 * PDF section "Check out page → Cart Interceptor Logic" requires that
 * Zone 3 (RoW) + cart > 2 kg orders bypass Stripe instant payment and
 * land in a manual-quote workflow:
 *
 *   1. Order submitted → status `awaiting_shipping_quote`.   ← handled here.
 *   2. Business prices the carrier rate and follows up with the customer
 *      OFFLINE (email/payment handled outside the app — there is no admin UI).
 *
 * This endpoint handles step 1: validate the trigger conditions, persist
 * the order as `awaiting_shipping_quote`, email the business the quotation
 * PDF so someone can price the carrier rate, email the customer a plain
 * "request received" notice, and redirect the browser to
 * `/order/awaiting-quote`. The business then completes step 2 offline.
 *
 * Re-running the trigger check server-side means a client that
 * bypasses the disabled Place Order button cannot trick us into
 * routing a normal order through here.
 */

const ALLOWED_COUNTRY_CODES = new Set(ALLOWED_COUNTRIES.map((c) => c.code));

/** Where the "shipping quote requested" notice is sent. Defaults to the
 *  production-test inbox; set QUOTE_NOTIFICATION_EMAIL=contact@betterflags.eu
 *  in production. */
const QUOTE_NOTIFICATION_EMAIL =
  process.env.QUOTE_NOTIFICATION_EMAIL || "okapokafernado@gmail.com";

/** Human-readable one-line summary of a cart line for the notification email. */
function describeLine(item: CartItem): string {
  if (item.kind === "custom") {
    const bits = [
      item.selections.model?.name,
      item.selections.size?.name,
      item.selections.configuration?.name,
    ].filter(Boolean);
    const suffix = bits.length ? ` · ${bits.join(" · ")}` : "";
    return `${item.flagName}${suffix} ×${item.quantity}`;
  }
  const label = item.skuLabel ? ` (${item.skuLabel})` : "";
  return `${item.productName}${label} ×${item.quantity}`;
}

type ShippingAddressInput = {
  fullName?: string;
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
};

export async function POST(request: Request) {
  let body: {
    items: CartItem[];
    customerEmail?: string;
    shippingAddress?: ShippingAddressInput;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: "Cart is empty." }, { status: 400 });
  }

  const customerEmail =
    typeof body.customerEmail === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail.trim())
      ? body.customerEmail.trim()
      : null;
  if (!customerEmail) {
    return NextResponse.json(
      { error: "A valid email is required for quote requests." },
      { status: 400 },
    );
  }

  const addr = body.shippingAddress ?? {};
  const countryCode = (addr.country ?? "").toUpperCase();
  if (!ALLOWED_COUNTRY_CODES.has(countryCode)) {
    return NextResponse.json(
      { error: "Unsupported shipping country." },
      { status: 400 },
    );
  }
  for (const field of ["fullName", "street", "city", "zip"] as const) {
    if (!addr[field] || !String(addr[field]).trim()) {
      return NextResponse.json(
        { error: `Shipping address missing: ${field}.` },
        { status: 400 },
      );
    }
  }

  // Re-verify the Cart Interceptor trigger server-side, using the SAME
  // predicate as the checkout page: an order needs a manual quote exactly when
  // quoteShipping(...).kind === "manual" — which (per the PDF) is Zone 3 + over
  // 2 kg. Zone 1/2 always resolve to fixed/carrier here, so they're rejected
  // and routed back to standard checkout. Single source of truth: this matches
  // `isManualQuote` in /checkout (skills/cartInterceptor.md "single predicate").
  const zone = zoneFor(countryCode);
  const totalGrams = cartTotalGrams(body.items);
  if (quoteShipping(totalGrams, zone).kind !== "manual") {
    return NextResponse.json(
      {
        error:
          "This order does not qualify for the manual quote flow. Use standard checkout.",
      },
      { status: 400 },
    );
  }

  try {
  const supabase = createSupabaseAdminClient();
  const reference = `BF-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;

  // Sequential quote number for the visible NUMBER cell, e.g. "2026-0007".
  // Counts the quote requests already recorded this year and adds one. Low
  // volume + offline flow, so a simple count is fine (no DB sequence needed);
  // a count failure just falls back to a timestamp-based suffix.
  // Quote number carries a "Q-" prefix (spec §6). On acceptance the SAME core
  // converts to "INV-…" (corresponding/linked numbers) — see /api/quote/[ref]/accept.
  const year = new Date().getFullYear();
  let quoteNumber = `Q-${year}-${String(Date.now() % 10000).padStart(4, "0")}`;
  try {
    const { count } = await supabase
      .from("stripe_orders")
      .select("reference", { count: "exact", head: true })
      .eq("status", "awaiting_shipping_quote")
      .gte("created_at", `${year}-01-01T00:00:00.000Z`);
    quoteNumber = `Q-${year}-${String((count ?? 0) + 1).padStart(4, "0")}`;
  } catch (err) {
    console.error(`[request-quote] quote-number count failed for ${reference}:`, err);
  }
  // Persist the assigned number alongside the order (no schema column exists),
  // so a later re-render of the same order keeps the same number.
  const quoteMetaLine = { kind: "quote_meta" as const, quoteNumber };

  // Persist the customer's ship-to address as a pseudo-line in `items` (no
  // schema column exists for it). The quotation PDF reads this back so its TO
  // block is populated from the customer's own order. Mirrors how the
  // `shipping_quote` line rides along in the same array.
  const shipToLine = {
    kind: "ship_to" as const,
    fullName: addr.fullName ?? null,
    street: addr.street ?? null,
    city: addr.city ?? null,
    state: addr.state ?? null,
    zip: addr.zip ?? null,
    country: countryCode,
  };

  const { error: insertErr } = await supabase.from("stripe_orders").insert({
    reference,
    status: "awaiting_shipping_quote",
    amount_total_cents: 0, // total locked until the business prices shipping offline
    currency: body.items[0]?.currency ?? "EUR",
    items: [...body.items, shipToLine, quoteMetaLine],
    customer_email: customerEmail,
    customer_name: addr.fullName ?? null,
  });
  if (insertErr) {
    return NextResponse.json(
      { error: `Could not record quote request: ${insertErr.message}` },
      { status: 500 },
    );
  }

  const itemsLines = body.items.map(describeLine);

  // BUSINESS OWNER → the quotation PDF (built from this order). This is the
  // document the owner acts on. Best-effort: a PDF/send failure logs but never
  // blocks the customer's redirect.
  try {
    let attachments;
    try {
      const pdf = await buildQuotationPdf({
        reference,
        quoteNumber,
        items: [...body.items, shipToLine, quoteMetaLine],
        currency: body.items[0]?.currency ?? "EUR",
        customer_name: addr.fullName ?? null,
        customer_email: customerEmail,
        amount_total_cents: 0, // shipping not priced yet → total = items subtotal
      });
      attachments = [
        {
          filename: `Quotation-${reference}.pdf`,
          content: Buffer.from(pdf).toString("base64"),
          type: "application/pdf",
        },
      ];
    } catch (pdfErr) {
      console.error(`[request-quote] quotation PDF failed for ${reference}:`, pdfErr);
    }
    const { subject, html } = renderQuotationRequest({
      reference,
      customerName: addr.fullName ?? "Customer",
      customerEmail,
      country: countryCode,
      weightGrams: totalGrams,
    });
    const r = await sendEmail({
      to: QUOTE_NOTIFICATION_EMAIL,
      subject,
      html,
      replyTo: customerEmail,
      ...(attachments ? { attachments } : {}),
    });
    if (!r.ok) {
      console.error(`[request-quote] business quotation email failed for ${reference}: ${r.error}`);
    }
  } catch (err) {
    console.error(`[request-quote] business quotation email threw for ${reference}:`, err);
  }

  // CUSTOMER → a simple success notice listing the items they ordered. No PDF,
  // no payment link. Best-effort.
  try {
    const { subject, html } = renderQuotationReceived({
      reference,
      customerName: addr.fullName ?? "",
      itemsLines,
    });
    const r = await sendEmail({ to: customerEmail, subject, html });
    if (!r.ok) {
      console.error(`[request-quote] customer notice failed for ${reference}: ${r.error}`);
    }
  } catch (err) {
    console.error(`[request-quote] customer notice threw for ${reference}:`, err);
  }

  // RELATIVE url so the browser stays on the current origin. Using
  // NEXT_PUBLIC_SITE_URL (https://betterflags.com) here bounced local tests to
  // the live domain → "Not Found". Same fix as the dev checkout fallback.
  return NextResponse.json({
    reference,
    url: `/order/awaiting-quote?ref=${reference}`,
  });
  } catch (err) {
    console.error("[request-quote] unhandled error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
