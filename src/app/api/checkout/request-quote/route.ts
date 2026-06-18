import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ALLOWED_COUNTRIES, zoneFor } from "@/lib/shipping-zones";
import { cartTotalGrams, type CartItem } from "@/lib/cart";

/**
 * Cart Interceptor — Request Shipping Quote endpoint.
 *
 * PDF section "Check out page → Cart Interceptor Logic" requires that
 * Zone 3 (RoW) + cart > 2 kg orders bypass Stripe instant payment and
 * land in a manual-quote workflow:
 *
 *   1. Order submitted → status `awaiting_shipping_quote`.   ← handled here.
 *   2. Admin inputs manual shipping cost.                    ← REMOVED.
 *   3. System emails customer a Stripe Payment Link.         ← REMOVED.
 *
 * The admin surface (page + API + admin-notification email) was removed
 * 2026-06-17 — owner decided no admin dashboard is needed yet. This
 * endpoint now only handles step 1: validate the trigger conditions,
 * persist the order as `awaiting_shipping_quote`, and redirect the
 * browser to `/order/awaiting-quote`. There is no completion path yet:
 * an order parked here stays `awaiting_shipping_quote` until an admin
 * tool is rebuilt (see handoff §10.13).
 *
 * Re-running the trigger check server-side means a client that
 * bypasses the disabled Place Order button cannot trick us into
 * routing a normal order through here.
 */

const ALLOWED_COUNTRY_CODES = new Set(ALLOWED_COUNTRIES.map((c) => c.code));
const TRIGGER_WEIGHT_GRAMS = 2000;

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

  // Re-verify the Cart Interceptor trigger server-side. A request that
  // doesn't actually qualify should NOT land in the manual-quote queue.
  const zone = zoneFor(countryCode);
  const totalGrams = cartTotalGrams(body.items);
  if (zone !== 3 || totalGrams <= TRIGGER_WEIGHT_GRAMS) {
    return NextResponse.json(
      {
        error:
          "This order does not qualify for the manual quote flow. Use standard checkout.",
      },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdminClient();
  const reference = `BF-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;

  const { error: insertErr } = await supabase.from("stripe_orders").insert({
    reference,
    status: "awaiting_shipping_quote",
    amount_total_cents: 0, // total locked until admin sets shipping
    currency: body.items[0]?.currency ?? "EUR",
    items: body.items,
    customer_email: customerEmail,
    customer_name: addr.fullName ?? null,
  });
  if (insertErr) {
    return NextResponse.json(
      { error: `Could not record quote request: ${insertErr.message}` },
      { status: 500 },
    );
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    new URL(request.url).origin;

  return NextResponse.json({
    reference,
    url: `${siteUrl}/order/awaiting-quote?ref=${reference}`,
  });
}
