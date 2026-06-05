import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

type RtbClientItem = {
  kind: "rtb";
  productSlug: string;
  productName: string;
  skuId: string;
  skuLabel: string;
  imageUrl: string | null;
  quantity: number;
};

type CustomClientSelections = {
  model: { id: string; name: string } | null;
  size: { id: string; name: string } | null;
  pricing: { id: string; name: string; quantity?: number } | null;
  configuration: { id: string; name: string } | null;
  accessories: { id: string; name: string; quantity?: number }[];
  delivery: { id: string; name: string };
  designService: { id: string; name: string; price?: number } | null;
};

type CustomClientItem = {
  kind: "custom";
  flagSlug: string;
  flagName: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  currency: string;
  selections: CustomClientSelections;
  totals: {
    perFlag: number;
    accessoriesTotal: number;
    configPrice: number;
    deliveryPrice: number;
    designPrice: number;
    subtotal: number;
    total: number;
  };
  design: { url: string; name: string } | null;
};

type ClientCartItem = RtbClientItem | CustomClientItem;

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

type ItemSnapshot =
  | {
      kind: "rtb";
      skuId: string;
      skuName: string;
      productName: string;
      productSlug: string;
      quantity: number;
      unitAmount: number;
      currency: string;
    }
  | {
      kind: "custom";
      flagSlug: string;
      flagName: string;
      quantity: number;
      unitAmount: number;
      currency: string;
      selections: CustomClientSelections;
      totals: CustomClientItem["totals"];
      design: CustomClientItem["design"];
    };

function summariseCustom(item: CustomClientItem): string {
  const parts: string[] = [];
  if (item.selections.model?.name) parts.push(item.selections.model.name);
  if (item.selections.size?.name) parts.push(item.selections.size.name);
  if (item.selections.configuration?.name)
    parts.push(item.selections.configuration.name);
  if (item.selections.delivery?.name)
    parts.push(item.selections.delivery.name);
  if (item.selections.designService?.name)
    parts.push(item.selections.designService.name);
  if (item.selections.accessories.length > 0) {
    parts.push(
      `Accessories: ${item.selections.accessories
        .map((a) => `${a.name} ×${a.quantity ?? 1}`)
        .join(", ")}`,
    );
  }
  // Stripe caps `product_data.description` at 500 chars.
  return parts.join(" · ").slice(0, 480);
}

export async function POST(request: Request) {
  let body: { items: ClientCartItem[]; customerEmail?: string };
  try {
    body = (await request.json()) as {
      items: ClientCartItem[];
      customerEmail?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: "Cart is empty." }, { status: 400 });
  }

  // Only forward an email if it looks like one — Stripe rejects malformed
  // values. Leaving it undefined lets Stripe collect the email itself.
  const customerEmail =
    typeof body.customerEmail === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail.trim())
      ? body.customerEmail.trim()
      : undefined;

  const supabase = createSupabaseAdminClient();

  // ----- Authoritative SKU lookup for ready-to-buy items -----
  // Never trust client-supplied prices for RTB. Custom items carry a
  // client-computed price because the configuration permutations don't
  // map to a fixed SKU; we trust them as a tradeoff (same trust model
  // the /api/quote endpoint already uses).
  const rtbItems = body.items.filter(
    (i): i is RtbClientItem => i.kind === "rtb",
  );
  const customItems = body.items.filter(
    (i): i is CustomClientItem => i.kind === "custom",
  );

  const skuIds = Array.from(new Set(rtbItems.map((i) => i.skuId)));
  let byId = new Map<string, SkuRow>();
  if (skuIds.length > 0) {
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
    byId = new Map<string, SkuRow>();
    for (const s of (skuQuery.data ?? []) as unknown as SkuRow[]) {
      byId.set(s.id, s);
    }
  }

  // ----- Build Stripe line items + snapshot -----
  type StripeCreateParams = NonNullable<
    Parameters<Stripe["checkout"]["sessions"]["create"]>[0]
  >;
  type StripeLineItem = NonNullable<StripeCreateParams["line_items"]>[number];
  const lineItems: StripeLineItem[] = [];
  const itemSnapshot: ItemSnapshot[] = [];

  let totalCents = 0;
  let currency = "EUR";
  let hasCustom = false;

  for (const item of rtbItems) {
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
            kind: "rtb",
            sku_id: sku.id,
            product_slug: productSlug,
          },
        },
        unit_amount: unitAmount,
      },
    });

    itemSnapshot.push({
      kind: "rtb",
      skuId: sku.id,
      skuName: sku.name,
      productName,
      productSlug,
      quantity: qty,
      unitAmount,
      currency,
    });
  }

  for (const item of customItems) {
    hasCustom = true;
    const qty = Math.max(1, Math.floor(item.quantity));
    const cur = (item.currency ?? "EUR").toLowerCase();
    currency = (item.currency ?? "EUR").toUpperCase();
    const unitAmount = Math.round(item.unitPrice * 100);
    if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
      return NextResponse.json(
        { error: `Invalid custom item price for ${item.flagName}` },
        { status: 400 },
      );
    }
    totalCents += unitAmount * qty;

    lineItems.push({
      quantity: qty,
      price_data: {
        currency: cur,
        product_data: {
          name: `${item.flagName} (Custom)`,
          description: summariseCustom(item),
          images: item.imageUrl ? [item.imageUrl] : undefined,
          // Stripe metadata values cap at 500 chars and must be strings.
          // We store the structural breakdown here so the webhook can
          // reconstruct the order without re-reading the cart payload.
          metadata: {
            kind: "custom",
            flag_slug: item.flagSlug,
            model: item.selections.model?.name ?? "",
            size: item.selections.size?.name ?? "",
            configuration: item.selections.configuration?.name ?? "",
            delivery: item.selections.delivery?.name ?? "",
            design_service: item.selections.designService?.name ?? "",
            design_url: item.design?.url ?? "",
          },
        },
        unit_amount: unitAmount,
      },
    });

    itemSnapshot.push({
      kind: "custom",
      flagSlug: item.flagSlug,
      flagName: item.flagName,
      quantity: qty,
      unitAmount,
      currency,
      selections: item.selections,
      totals: item.totals,
      design: item.design,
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
      line_items: lineItems,
      client_reference_id: reference,
      customer_email: customerEmail,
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
      metadata: {
        reference,
        // Lets the webhook fast-path skip the items lookup for pure-RTB
        // orders without re-reading the row.
        has_custom: hasCustom ? "1" : "0",
      },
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
