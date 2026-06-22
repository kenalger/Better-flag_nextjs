import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ALLOWED_COUNTRIES, zoneFor } from "@/lib/shipping-zones";
import { quoteShipping } from "@/lib/shipping-rates";
import {
  sendJobOrderEmail,
  isCustomItem,
  type StoredCustomItem,
} from "@/lib/job-order";
import {
  sendCustomerInvoiceEmail,
  type InvoiceSnapshotItem,
} from "@/lib/customer-invoice";

type ShippingAddressInput = {
  fullName?: string;
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
};

const ALLOWED_COUNTRY_CODES = new Set(ALLOWED_COUNTRIES.map((c) => c.code));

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
  /** Catalog SKU from the cart line. Trusted same way as unitPrice — the
   *  configurator computes it via buildCatalogSku(). See
   *  skills/skuSetup.md. */
  catalogSku?: string | null;
  /** Per-flag weight from the cart line, integer grams. Trusted same way
   *  as unitPrice. See skills/unit_measurement.md. */
  weightGrams?: number | null;
};

type ClientCartItem = RtbClientItem | CustomClientItem;

type SkuRow = {
  id: string;
  name: string;
  slug: string;
  sku_code: string | null;
  weight_grams: number | null;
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
      imageUrl: string | null;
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
      imageUrl: string | null;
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
  let body: {
    items: ClientCartItem[];
    customerEmail?: string;
    shippingAddress?: ShippingAddressInput;
  };
  try {
    body = (await request.json()) as {
      items: ClientCartItem[];
      customerEmail?: string;
      shippingAddress?: ShippingAddressInput;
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

  // ----- Shipping address validation (Decision #2: /checkout form is the
  // single source of truth — Stripe does NOT re-collect / re-edit). -----
  const addr = body.shippingAddress ?? {};
  const countryCode = (addr.country ?? "").toUpperCase();
  if (!ALLOWED_COUNTRY_CODES.has(countryCode)) {
    return NextResponse.json(
      { error: "Unsupported shipping country." },
      { status: 400 },
    );
  }
  const required = ["fullName", "street", "city", "zip"] as const;
  for (const field of required) {
    if (!addr[field] || !String(addr[field]).trim()) {
      return NextResponse.json(
        { error: `Shipping address missing: ${field}.` },
        { status: 400 },
      );
    }
  }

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
        "id, name, slug, sku_code, weight_grams, price_value, price_currency, main_image_url, product_id, products!skus_product_id_fkey(name, slug)",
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
  // Aggregated shipping weight for the session. Per-line per-piece weight
  // multiplied by quantity. See skills/weightAndShipping.md.
  let totalWeightGrams = 0;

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

    // Catalog SKU + weight authoritative from DB, not client.
    const catalogSku = sku.sku_code ?? "";
    const lineWeightGrams = sku.weight_grams ?? 0;
    if (lineWeightGrams > 0) totalWeightGrams += lineWeightGrams * qty;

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
            catalog_sku: catalogSku,
            weight_grams: String(lineWeightGrams),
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
      imageUrl: sku.main_image_url ?? item.imageUrl ?? null,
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

    // Catalog SKU + per-flag weight come from the cart line (trusted same
    // way as unitPrice). Per-line aggregate weight = perFlag × qty.
    const catalogSku = item.catalogSku ?? "";
    const lineWeightGrams = item.weightGrams ?? 0;
    if (lineWeightGrams > 0) totalWeightGrams += lineWeightGrams * qty;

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
            catalog_sku: catalogSku,
            weight_grams: String(lineWeightGrams),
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
      imageUrl: item.imageUrl ?? null,
    });
  }

  // ----- Server-side shipping quote (Decision #1: rate matrix only this PR).
  // Manual-quote cells block here so the client can't bypass the gate. -----
  const zone = zoneFor(countryCode);
  const shippingQuote = quoteShipping(totalWeightGrams, zone);
  if (shippingQuote.kind === "manual") {
    return NextResponse.json(
      { error: "manual_quote_required" },
      { status: 400 },
    );
  }
  // Decision #4 visibility: warn for any line whose weight came in as 0.
  // The cart-total fallback ("treat missing as 0 g") is intentional, but
  // we want a log breadcrumb for owner follow-up.
  for (const item of body.items) {
    const w = "weightGrams" in item ? item.weightGrams ?? 0 : 0;
    if (item.kind === "custom" && (!w || w <= 0)) {
      console.warn(
        `[checkout] custom line has no weight: flag=${item.flagSlug}`,
      );
    }
  }
  const shippingCents =
    shippingQuote.kind === "fixed" ? Math.round(shippingQuote.eur * 100) : 0;
  totalCents += shippingCents;

  const reference = `BF-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;

  // ----- Stripe-less DEV fallback -------------------------------------------
  // When STRIPE_SECRET_KEY is unset we can't create a Checkout session. To let
  // the owner test the order → Job Order email pipeline locally, persist the
  // order as paid and fire the production email directly (the SAME
  // `sendJobOrderEmail` the webhook uses), then send the browser to the
  // success page. This branch is impossible in prod, where STRIPE_SECRET_KEY
  // is always set. See skills/jobOrderEmail.md.
  if (!process.env.STRIPE_SECRET_KEY) {
    const { error: insertErr } = await supabase.from("stripe_orders").insert({
      reference,
      status: "paid",
      amount_total_cents: totalCents,
      currency,
      items: itemSnapshot,
      customer_email: customerEmail ?? null,
      customer_name: addr.fullName ?? null,
    });
    if (insertErr) {
      return NextResponse.json(
        { error: `Could not create order: ${insertErr.message}` },
        { status: 500 },
      );
    }

    let emailResult: Awaited<ReturnType<typeof sendJobOrderEmail>> | undefined;
    if (hasCustom) {
      // itemSnapshot's custom arm carries a superset of StoredCustomItem's
      // fields (its `totals` has extra keys), so the type guard can't narrow
      // structurally — cast after the runtime `kind === "custom"` filter.
      const customs = itemSnapshot.filter(
        isCustomItem,
      ) as unknown as StoredCustomItem[];
      try {
        // Ship-To comes from the /checkout form, not a hardcoded address.
        const countryName =
          ALLOWED_COUNTRIES.find((c) => c.code === countryCode)?.name ??
          countryCode;
        const addressLine = [
          addr.street,
          [addr.city, addr.state, addr.zip].filter(Boolean).join(", "),
          countryName,
        ]
          .filter((l) => l && l.trim())
          .join(", ");
        emailResult = await sendJobOrderEmail(reference, customs, {
          name: addr.fullName ?? null,
          address: addressLine,
          email: customerEmail ?? null,
        });
      } catch (err) {
        console.error(
          `[checkout:dev] Job Order email failed for ${reference}:`,
          err,
        );
      }
    }

    // Send the customer their order confirmation / invoice (every order,
    // RTB or custom). Best-effort — never blocks the order.
    try {
      const countryName =
        ALLOWED_COUNTRIES.find((c) => c.code === countryCode)?.name ??
        countryCode;
      const shipTo = [
        addr.fullName,
        addr.street,
        [addr.city, addr.state, addr.zip].filter(Boolean).join(", "),
        countryName,
      ]
        .filter(Boolean)
        .join("\n");
      await sendCustomerInvoiceEmail({
        reference,
        customerEmail,
        customerName: addr.fullName ?? null,
        shipTo,
        items: itemSnapshot as unknown as InvoiceSnapshotItem[],
        currency,
        totalCents,
        shippingCents,
        shippingKind: shippingQuote.kind,
        zone,
        totalWeightGrams,
        siteUrl: new URL(request.url).origin,
      });
    } catch (err) {
      console.error(
        `[checkout:dev] customer invoice email failed for ${reference}:`,
        err,
      );
    }

    console.warn(
      `[checkout:dev] STRIPE_SECRET_KEY unset — order ${reference} marked paid WITHOUT payment. Test mode only. Job Order email:`,
      emailResult ?? "(no custom lines)",
    );
    // Relative URL so the browser stays on the current origin (localhost in
    // dev) instead of bouncing to NEXT_PUBLIC_SITE_URL (the live domain).
    return NextResponse.json({
      url: `/order/success?ref=${reference}`,
      reference,
    });
  }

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

    // Create a Stripe Customer with the shipping address pre-filled so the
    // hosted page can SKIP shipping_address_collection entirely (Decision
    // #2: /checkout form is the single source of truth). Stripe will show
    // the pre-filled address on the payment page; the user does not edit
    // it there.
    const customer = await stripe.customers.create({
      email: customerEmail,
      name: addr.fullName,
      shipping: {
        name: addr.fullName!,
        address: {
          line1: addr.street!,
          city: addr.city!,
          state: addr.state || undefined,
          postal_code: addr.zip!,
          country: countryCode,
        },
      },
      metadata: { reference },
    });

    // Build the shipping_options entry. Carrier-rate cells (Decision #3)
    // ship at €0 with a transparent label; the difference is settled out
    // of band. Fixed-rate cells charge the matrix value verbatim.
    const shippingDisplayName =
      shippingQuote.kind === "fixed"
        ? `Shipping (Zone ${zone})`
        : `Carrier rate (Zone ${zone}) — billed after order`;
    const shippingOption: NonNullable<
      Parameters<Stripe["checkout"]["sessions"]["create"]>[0]
    >["shipping_options"] = [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: shippingDisplayName,
          fixed_amount: {
            amount: shippingCents,
            currency: currency.toLowerCase(),
          },
        },
      },
    ];

    session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      client_reference_id: reference,
      customer: customer.id,
      // shipping_address_collection intentionally OMITTED — see Decision #2.
      shipping_options: shippingOption,
      phone_number_collection: { enabled: true },
      automatic_tax: { enabled: false },
      success_url: `${siteUrl}/order/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/order/cancelled?ref=${reference}`,
      metadata: {
        reference,
        // Lets the webhook fast-path skip the items lookup for pure-RTB
        // orders without re-reading the row.
        has_custom: hasCustom ? "1" : "0",
        // Aggregate shipping weight (Σ perFlag × qty across all lines).
        // Stripe stores metadata as strings. Consumers parseInt() as
        // needed. See skills/weightAndShipping.md.
        total_weight_grams: String(totalWeightGrams),
        shipping_zone: String(zone),
        shipping_kind: shippingQuote.kind,
        shipping_eur: String(
          shippingQuote.kind === "fixed" ? shippingQuote.eur : 0,
        ),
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
