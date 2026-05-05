import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

type ClientCartItem = {
  productSlug: string;
  productName: string;
  skuId: string;
  skuLabel: string;
  imageUrl: string | null;
  quantity: number;
};

type SkuRow = {
  id: string;
  name: string;
  slug: string;
  price_value: number | null;
  price_currency: string | null;
  main_image_url: string | null;
  product_id: string;
  products:
    | { name: string; slug: string }
    | { name: string; slug: string }[]
    | null;
};

export async function POST(request: Request) {
  let body: { items: ClientCartItem[] };
  try {
    body = (await request.json()) as { items: ClientCartItem[] };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { error: "Cart is empty." },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdminClient();
  const skuIds = Array.from(new Set(body.items.map((i) => i.skuId)));

  // Authoritative price lookup — never trust client-supplied prices.
  // Disambiguate the two relationships between skus ↔ products by naming
  // the FK explicitly: skus.product_id → products.id (`skus_product_id_fkey`).
  const skuQuery = await supabase
    .from("skus")
    .select(
      "id, name, slug, price_value, price_currency, main_image_url, product_id, products!skus_product_id_fkey(name, slug)",
    )
    .in("id", skuIds);
  if (skuQuery.error) {
    return NextResponse.json(
      { error: `Could not load SKUs: ${skuQuery.error.message}` },
      { status: 500 },
    );
  }
  const skus = (skuQuery.data ?? []) as unknown as SkuRow[];
  const byId = new Map<string, SkuRow>();
  for (const s of skus) byId.set(s.id, s);

  // Build Stripe line items + a snapshot for our DB.
  type StripeCreateParams = NonNullable<
    Parameters<Stripe["checkout"]["sessions"]["create"]>[0]
  >;
  type StripeLineItem = NonNullable<StripeCreateParams["line_items"]>[number];
  const lineItems: StripeLineItem[] = [];
  const itemSnapshot: Array<{
    skuId: string;
    skuName: string;
    productName: string;
    productSlug: string;
    quantity: number;
    unitAmount: number;
    currency: string;
  }> = [];

  let totalCents = 0;
  let currency = "EUR";

  for (const item of body.items) {
    const sku = byId.get(item.skuId);
    if (!sku || sku.price_value == null) {
      return NextResponse.json(
        { error: `Unknown or unpriced SKU: ${item.skuId}` },
        { status: 400 },
      );
    }
    const product = Array.isArray(sku.products) ? sku.products[0] : sku.products;
    const productName = product?.name ?? item.productName;
    const productSlug = product?.slug ?? item.productSlug;
    const cur = (sku.price_currency ?? "EUR").toLowerCase();
    currency = (sku.price_currency ?? "EUR").toUpperCase();
    const unitAmount = Math.round(Number(sku.price_value) * 100);
    const qty = Math.max(1, Math.floor(item.quantity));
    totalCents += unitAmount * qty;

    lineItems.push({
      quantity: qty,
      price_data: {
        currency: cur,
        product_data: {
          name: productName,
          description: item.skuLabel || sku.name,
          images: sku.main_image_url ? [sku.main_image_url] : undefined,
          metadata: {
            sku_id: sku.id,
            product_slug: productSlug,
          },
        },
        unit_amount: unitAmount,
      },
    });

    itemSnapshot.push({
      skuId: sku.id,
      skuName: sku.name,
      productName,
      productSlug,
      quantity: qty,
      unitAmount,
      currency,
    });
  }

  const reference = `BF-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;

  // Pre-insert the order so the webhook can match by `client_reference_id`
  // and update its status when payment completes.
  const { error: insertErr } = await supabase.from("stripe_orders").insert({
    reference,
    status: "pending",
    amount_total_cents: totalCents,
    currency,
    items: itemSnapshot,
  });
  if (insertErr) {
    return NextResponse.json(
      { error: `Could not create order: ${insertErr.message}` },
      { status: 500 },
    );
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    new URL(request.url).origin;

  let session;
  try {
    const stripe = getStripe();
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Apple Pay / Google Pay are auto-enabled when "card" is in the list
      // and the merchant + browser support them. Other methods (iDEAL,
      // Bancontact, Klarna, …) are toggled per-region in the Stripe
      // Dashboard → Payments → Payment methods, and Stripe surfaces them
      // automatically when this list is omitted. We let Stripe decide.
      // payment_method_types: ["card", "ideal", "bancontact"],
      line_items: lineItems,
      client_reference_id: reference,
      shipping_address_collection: {
        allowed_countries: [
          "NL", "BE", "DE", "FR", "GB", "IE", "ES", "IT",
          "AT", "DK", "SE", "NO", "FI", "PT", "PL", "CZ",
          "LU", "CH", "US", "CA",
        ],
      },
      phone_number_collection: { enabled: true },
      automatic_tax: { enabled: false },
      success_url: `${siteUrl}/order/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/order/cancelled?ref=${reference}`,
      metadata: { reference },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not create Stripe Checkout session.",
      },
      { status: 500 },
    );
  }

  // Persist the Stripe session id so the webhook + success page can
  // reconcile.
  await supabase
    .from("stripe_orders")
    .update({ stripe_session_id: session.id })
    .eq("reference", reference);

  if (!session.url) {
    return NextResponse.json(
      { error: "Stripe did not return a checkout URL." },
      { status: 500 },
    );
  }

  return NextResponse.json({ url: session.url, reference });
}
