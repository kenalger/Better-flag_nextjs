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
import { resolveTax, type TaxResult } from "@/lib/tax-resolver";
import { ORDER_FEE_CENTS } from "@/lib/pricing-modules";
import { validateEuVat } from "@/lib/vies";
import {
  dueDatePlus14,
  nextProvisionalInvoiceNumber,
  BETTER_FLAGS_IBAN,
} from "@/lib/invoice-issue";

type ShippingAddressInput = {
  fullName?: string;
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
};

const ALLOWED_COUNTRY_CODES = new Set(ALLOWED_COUNTRIES.map((c) => c.code));

// VAT (spec §2) and pay-by-invoice (spec §5) are the checkout's defined
// behaviour — applied directly, per the spec. (Rate values in eu-vat-rates.ts
// must be kept correct — spec §2 "if it is wrong, the invoices are legally
// wrong" — but that's data correctness, not a feature toggle.)

/**
 * Payment methods offered on orders that contain a custom (production-dispatch)
 * line. SEPA Direct Debit is intentionally EXCLUDED here (Decision #6): it
 * settles over days and can charge back, which is unsafe for an order we ship
 * to production. Apple Pay / Google Pay are surfaced under "card" — they are
 * NOT separate payment_method_types entries, so they stay available.
 *
 * Pure-RTB carts omit payment_method_types entirely → fully automatic /
 * dashboard-controlled (SEPA included there). Keep this list as the single
 * source of truth for the custom-order method set — enabling a new method for
 * custom orders is a one-line change here (and it must also be enabled in the
 * Stripe Dashboard). See skills/stripe_integration.md §3.1.
 */
const CUSTOM_ORDER_PAYMENT_METHODS: NonNullable<
  NonNullable<
    Parameters<Stripe["checkout"]["sessions"]["create"]>[0]
  >["payment_method_types"]
> = ["card", "ideal", "bancontact", "klarna", "link"];

// The pinned Stripe types don't expose a `SessionCreateParams` namespace, so we
// derive the line-item / shipping-option element types from the create()
// signature (same approach as CUSTOM_ORDER_PAYMENT_METHODS above).
type CheckoutSessionCreateParams = NonNullable<
  Parameters<Stripe["checkout"]["sessions"]["create"]>[0]
>;
type CheckoutLineItem = NonNullable<
  CheckoutSessionCreateParams["line_items"]
>[number];
type CheckoutShippingOption = NonNullable<
  CheckoutSessionCreateParams["shipping_options"]
>[number];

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
    }
  // Flat, order-level "Custom costs" fee (spec §18). Persisted as a pseudo-line
  // (like vat_meta / ship_to) so downstream receipts/invoices can itemise it.
  // Product-row renderers filter by `kind === "rtb" | "custom"`, so this kind is
  // ignored there and only surfaces where the breakdown is rendered.
  | {
      kind: "order_fee";
      amountCents: number;
      currency: string;
    };

/** One-line summary of a custom flag's selections for the Stripe line-item
 *  description. Stripe caps `product_data.description` at 500 chars. */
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
  return parts.join(" · ").slice(0, 480);
}

export async function POST(request: Request) {
  let body: {
    items: ClientCartItem[];
    customerEmail?: string;
    shippingAddress?: ShippingAddressInput;
    // B2B / adaptive checkout (spec §1–§4). vatValidated from the client is
    // intentionally NOT in this type — the server re-validates via VIES.
    isBusiness?: boolean;
    companyName?: string | null;
    vatNumber?: string | null;
    billingAddress?: ShippingAddressInput | null;
    termsAcceptedAt?: string | null;
    payByInvoice?: boolean;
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
  const itemSnapshot: ItemSnapshot[] = [];
  // Itemised line items for the hosted Checkout Session. Goods (RTB + custom),
  // the flat order fee, and VAT are pushed here; shipping is billed as a
  // shipping_option. Σ(line_items) + shipping == grandTotalCents (all integer
  // cents, so the Stripe-charged total matches amount_total_cents exactly).
  const lineItems: CheckoutLineItem[] = [];

  let totalCents = 0;
  // Base currency is forced to EUR for the whole order (the store sells in EUR
  // and Stripe requires every line item in a session to share one currency).
  // Per-row price_currency / cart currency values are ignored on purpose.
  const currency = "EUR";
  const lineCurrency = "eur";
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
    const unitAmount = Math.round(Number(sku.price_value) * 100);
    const qty = Math.max(1, Math.floor(item.quantity));
    totalCents += unitAmount * qty;

    // Per-piece weight authoritative from DB, not client.
    const lineWeightGrams = sku.weight_grams ?? 0;
    if (lineWeightGrams > 0) totalWeightGrams += lineWeightGrams * qty;

    lineItems.push({
      quantity: qty,
      price_data: {
        currency: lineCurrency,
        product_data: {
          name: productName,
          description: item.skuLabel || sku.name,
          images: sku.main_image_url ? [sku.main_image_url] : undefined,
          metadata: {
            kind: "rtb",
            sku_id: sku.id,
            product_slug: productSlug,
            catalog_sku: sku.sku_code ?? "",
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
    const unitAmount = Math.round(item.unitPrice * 100);
    if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
      return NextResponse.json(
        { error: `Invalid custom item price for ${item.flagName}` },
        { status: 400 },
      );
    }
    totalCents += unitAmount * qty;

    // Per-flag weight from the cart line. Per-line aggregate = perFlag × qty.
    const lineWeightGrams = item.weightGrams ?? 0;
    if (lineWeightGrams > 0) totalWeightGrams += lineWeightGrams * qty;

    lineItems.push({
      quantity: qty,
      price_data: {
        currency: lineCurrency,
        product_data: {
          name: `${item.flagName} (Custom)`,
          description: summariseCustom(item),
          images: item.imageUrl ? [item.imageUrl] : undefined,
          // Stripe metadata values cap at 500 chars and must be strings; the
          // structural breakdown lets the dashboard/receipt read the config.
          metadata: {
            kind: "custom",
            flag_slug: item.flagSlug,
            model: item.selections.model?.name ?? "",
            size: item.selections.size?.name ?? "",
            configuration: item.selections.configuration?.name ?? "",
            delivery: item.selections.delivery?.name ?? "",
            design_service: item.selections.designService?.name ?? "",
            design_url: item.design?.url ?? "",
            catalog_sku: item.catalogSku ?? "",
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

  // ----- Custom costs fee (spec §18) — flat, once per order, whenever the cart
  // has ≥1 custom line. Added to the ex-VAT base BEFORE shipping + VAT so VAT is
  // charged on it and it flows into grandTotalCents. Order-level, not per-line:
  // it never touches a custom line's unitPrice or totals. Persisted as an
  // `order_fee` pseudo-line so receipts/invoices can itemise the breakdown. -----
  if (hasCustom) {
    totalCents += ORDER_FEE_CENTS;
    itemSnapshot.push({
      kind: "order_fee",
      amountCents: ORDER_FEE_CENTS,
      currency,
    });
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: lineCurrency,
        product_data: { name: "Custom costs" },
        unit_amount: ORDER_FEE_CENTS,
      },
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

  // ----- B2B fields (spec §1–§4) -----
  const isBusiness = body.isBusiness === true;
  const companyName =
    isBusiness && typeof body.companyName === "string"
      ? body.companyName.trim() || null
      : null;
  const vatNumber =
    isBusiness && typeof body.vatNumber === "string"
      ? body.vatNumber.trim() || null
      : null;
  const billingCountry =
    isBusiness && body.billingAddress?.country
      ? String(body.billingAddress.country).toUpperCase()
      : "";
  // VAT is determined by the invoice/billing country for a business with a
  // separate invoice address, otherwise the delivery country.
  const vatCountry = billingCountry || countryCode;
  const termsAcceptedAt =
    typeof body.termsAcceptedAt === "string" ? body.termsAcceptedAt : null;

  // ----- VAT (step 1.6/2.x) — flag-gated; OFF = exact current ex-VAT behaviour.
  // Computed server-side via THE tax resolver (never the client). CRITICAL
  // (spec §9): we re-validate the VAT number against VIES HERE — the client's
  // vatValidated is never trusted, so a forged flag can't unlock 0% reverse
  // charge. Prices are ex-VAT, so VAT is added on top of goods + shipping.
  const vatValidated =
    isBusiness && vatNumber ? (await validateEuVat(vatNumber)).valid : false;
  // Typed nullable so the downstream `vat_meta`/VAT-line null-guards stay valid;
  // it is always computed now (VAT is the spec's behaviour, not a toggle).
  const vat: TaxResult | null = resolveTax({
    isBusiness,
    buyerCountry: vatCountry,
    vatNumber,
    vatValidated,
    subtotalExclVatCents: totalCents,
  });
  const vatCents = vat?.vatAmountCents ?? 0;
  // The amount actually charged / recorded once VAT is on (== totalCents off).
  const grandTotalCents = totalCents + vatCents;

  // Persist the VAT breakdown as a pseudo-line in the items snapshot (same
  // pattern as quote_meta / ship_to). Promotes to real columns in step 3.5.
  if (vat) {
    itemSnapshot.push({
      kind: "vat_meta",
      rateBp: vat.vatRateBp,
      amountCents: vat.vatAmountCents,
      note: vat.note,
      reverseCharge: vat.reverseCharge,
      exported: vat.exported,
      outcome: vat.outcome,
    } as unknown as (typeof itemSnapshot)[number]);
  }

  // Persist B2B + terms metadata as a pseudo-line (interim store; promotes to
  // real columns in step 3.5). Captured for every order that is a business
  // order or has accepted terms — so the terms timestamp (spec §4) is always on
  // record. vatValidated here is the SERVER-confirmed value, not the client's.
  if (isBusiness || termsAcceptedAt) {
    itemSnapshot.push({
      kind: "checkout_meta",
      isBusiness,
      companyName,
      vatNumber,
      vatValidated,
      billingAddress: isBusiness ? body.billingAddress ?? null : null,
      termsAcceptedAt,
    } as unknown as (typeof itemSnapshot)[number]);
  }

  const reference = `BF-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;

  // ----- Pay by invoice (spec §5/§6/§7, Phase 4) — business orders only, behind
  // its own flag. Creates an `invoiced` order (due +14d), a durable Stripe
  // Payment Link, issues + emails the invoice PDF, and SKIPS the pay-now Stripe
  // session entirely. -----
  const payByInvoice =
    isBusiness && body.payByInvoice === true && !!termsAcceptedAt;
  if (payByInvoice) {
    const now = new Date();
    const invoiceNumber = await nextProvisionalInvoiceNumber(supabase, now);
    const due = dueDatePlus14(now);

    // Durable Stripe Payment Link for the grand total (best-effort).
    let payLink = "";
    if (process.env.STRIPE_SECRET_KEY) {
      try {
        const stripe = getStripe();
        const price = await stripe.prices.create({
          currency: lineCurrency,
          unit_amount: grandTotalCents,
          product_data: { name: `Invoice ${invoiceNumber}` },
        });
        const link = await stripe.paymentLinks.create({
          line_items: [{ price: price.id, quantity: 1 }],
          metadata: { reference, invoice_number: invoiceNumber },
        });
        // Appending client_reference_id to a Payment Link URL makes Stripe set
        // it on the resulting Checkout Session, so the webhook can match this
        // payment back to the invoiced order (4.4).
        payLink = `${link.url}?client_reference_id=${encodeURIComponent(reference)}`;
      } catch (err) {
        console.error(`[invoice] payment link failed for ${reference}:`, err);
      }
    }

    // Invoice "TO" block: the separate invoice address if given, else delivery.
    const invAddr = body.billingAddress ?? addr;
    const invoiceItems = [
      ...itemSnapshot,
      {
        kind: "ship_to" as const,
        fullName: companyName ?? invAddr.fullName ?? null,
        street: invAddr.street ?? null,
        city: invAddr.city ?? null,
        state: invAddr.state ?? null,
        zip: invAddr.zip ?? null,
        country: (invAddr.country ?? countryCode) || null,
      },
    ];

    const { error: insErr } = await supabase.from("stripe_orders").insert({
      reference,
      status: "invoiced",
      financial_status: "invoiced",
      amount_total_cents: grandTotalCents,
      currency,
      items: invoiceItems,
      customer_email: customerEmail ?? null,
      customer_name: addr.fullName ?? null,
      is_business: true,
      company_name: companyName,
      vat_number: vatNumber,
      vat_validated: vatValidated,
      vat_rate_bp: vat?.vatRateBp ?? null,
      vat_amount_cents: vat?.vatAmountCents ?? null,
      billing_address: body.billingAddress ?? null,
      payment_method: "invoice",
      terms_accepted_at: termsAcceptedAt,
      invoice_number: invoiceNumber,
      due_at: due.iso,
    });
    if (insErr) {
      return NextResponse.json(
        { error: `Could not create invoice: ${insErr.message}` },
        { status: 500 },
      );
    }

    if (customerEmail) {
      // Rich, branded receipt (same look as the paid-order email), adapted for
      // an unpaid invoice: the Moneybird INVOICE PDF is attached in `due` state
      // (as before) AND a "Payment due" callout (amount, due date, pay link,
      // IBAN) is rendered via `invoicePayment`. Best-effort — never blocks.
      const countryName =
        ALLOWED_COUNTRIES.find((c) => c.code === (invAddr.country ?? countryCode))
          ?.name ??
        (invAddr.country ?? countryCode);
      const shipTo = [
        companyName ?? invAddr.fullName,
        invAddr.street,
        [invAddr.city, invAddr.state, invAddr.zip].filter(Boolean).join(", "),
        countryName,
      ]
        .filter(Boolean)
        .join("\n");
      try {
        await sendCustomerInvoiceEmail({
          reference,
          customerEmail,
          customerName: addr.fullName ?? null,
          shipTo,
          items: invoiceItems as unknown as InvoiceSnapshotItem[],
          currency,
          totalCents: grandTotalCents,
          shippingCents,
          shippingKind: shippingQuote.kind,
          zone,
          totalWeightGrams,
          siteUrl: new URL(request.url).origin,
          invoice: {
            number: invoiceNumber,
            paymentState: {
              kind: "due",
              dueDate: due.label,
              payLink,
              iban: BETTER_FLAGS_IBAN,
            },
          },
          invoicePayment: {
            invoiceNumber,
            amountDue: grandTotalCents / 100,
            dueDateLabel: due.label,
            payLink,
            iban: BETTER_FLAGS_IBAN,
          },
        });
      } catch (err) {
        console.error(
          `[invoice] customer invoice email failed for ${reference}:`,
          err,
        );
      }
    }

    return NextResponse.json({
      url: `/order/invoiced?ref=${reference}`,
      reference,
    });
  }

  // Persist the delivery address as a `ship_to` pseudo-line: a durable snapshot
  // used by the customer-invoice email and the Stripe-less dev fallback, and as
  // an address fallback if the webhook ever fulfils from the PaymentIntent
  // event. The hosted Checkout Session itself carries the address via the
  // pre-filled Stripe Customer created below.
  itemSnapshot.push({
    kind: "ship_to" as const,
    fullName: addr.fullName ?? null,
    street: addr.street ?? null,
    city: addr.city ?? null,
    state: addr.state ?? null,
    zip: addr.zip ?? null,
    country: countryCode || null,
  } as unknown as (typeof itemSnapshot)[number]);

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
      amount_total_cents: grandTotalCents,
      currency,
      items: itemSnapshot,
      customer_email: customerEmail ?? null,
      customer_name: addr.fullName ?? null,
      is_business: isBusiness,
      company_name: companyName,
      vat_number: vatNumber,
      vat_validated: vatValidated,
      vat_rate_bp: vat?.vatRateBp ?? null,
      vat_amount_cents: vat?.vatAmountCents ?? null,
      billing_address: body.billingAddress ?? null,
      payment_method: "stripe",
      terms_accepted_at: termsAcceptedAt,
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
        totalCents: grandTotalCents,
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
  // and update its status when payment completes. B2B/VAT context is promoted
  // to real columns (migration 0005) so the webhook can read `is_business`
  // directly rather than digging through the items pseudo-lines.
  const { error: insertErr } = await supabase.from("stripe_orders").insert({
    reference,
    status: "pending",
    amount_total_cents: grandTotalCents,
    currency,
    items: itemSnapshot,
    customer_email: customerEmail ?? null,
    customer_name: addr.fullName ?? null,
    is_business: isBusiness,
    company_name: companyName,
    vat_number: vatNumber,
    vat_validated: vatValidated,
    vat_rate_bp: vat?.vatRateBp ?? null,
    vat_amount_cents: vat?.vatAmountCents ?? null,
    billing_address: body.billingAddress ?? null,
    payment_method: "stripe",
    terms_accepted_at: termsAcceptedAt,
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

  // ----- Hosted Stripe Checkout Session (spec §5). We redirect the browser to
  // Stripe's hosted payment page — only the server-side STRIPE_SECRET_KEY is
  // needed; there is NO publishable key in the browser. The grand total (goods +
  // order fee + shipping + VAT) is charged as itemised line items + a
  // shipping_option so the Stripe-charged total equals amount_total_cents
  // exactly. -----
  let session: Stripe.Checkout.Session;
  try {
    const stripe = getStripe();

    // VAT (spec §2) is added on top of goods + shipping as its own line item, so
    // the charged total matches grandTotalCents to the cent (all integer cents;
    // no float rounding). Omitted entirely when the resolver charges 0% VAT.
    if (vatCents > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: lineCurrency,
          product_data: { name: `VAT (${(vat?.vatRateBp ?? 0) / 100}%)` },
          unit_amount: vatCents,
        },
      });
    }

    // Pre-fill the delivery address onto a Stripe Customer so the hosted page
    // can SKIP shipping_address_collection (Decision #2: /checkout is the single
    // source of truth — Stripe does NOT re-collect it). The webhook reads this
    // back (customer retrieve) to build the Job Order / Intervlag dispatch
    // address. The email prefills from the customer, so we do NOT also pass
    // `customer_email` (Stripe rejects `customer` + `customer_email` together).
    const customer = await stripe.customers.create({
      email: customerEmail,
      name: addr.fullName,
      shipping: {
        name: addr.fullName ?? "",
        address: {
          line1: addr.street ?? "",
          city: addr.city ?? "",
          state: addr.state || undefined,
          postal_code: addr.zip ?? "",
          country: countryCode,
        },
      },
      metadata: { reference },
    });

    // Shipping billed as a fixed-amount shipping_option (matrix value). Manual
    // quotes are already rejected above, so this is always a fixed rate.
    const shippingOptions: CheckoutShippingOption[] =
      shippingCents > 0
        ? [
            {
              shipping_rate_data: {
                type: "fixed_amount",
                display_name: `Shipping (Zone ${zone})`,
                fixed_amount: { amount: shippingCents, currency: lineCurrency },
              },
            },
          ]
        : [];

    // Metadata mirrored onto BOTH the session and its PaymentIntent so the
    // webhook can read it from either event (checkout.session.* or
    // payment_intent.*). Stripe stores metadata as strings.
    const metadata: Record<string, string> = {
      reference,
      // Lets the webhook fast-path skip the items lookup for pure-RTB orders.
      has_custom: hasCustom ? "1" : "0",
      total_weight_grams: String(totalWeightGrams),
      shipping_zone: String(zone),
      shipping_kind: shippingQuote.kind,
      shipping_eur: String(
        shippingQuote.kind === "fixed" ? shippingQuote.eur : 0,
      ),
      vat_cents: String(vatCents),
      vat_rate_bp: String(vat?.vatRateBp ?? 0),
      vat_outcome: vat?.outcome ?? "none",
      order_fee_cents: String(hasCustom ? ORDER_FEE_CENTS : 0),
    };

    session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      client_reference_id: reference,
      customer: customer.id,
      // Custom (production-dispatch) carts get an explicit method list that
      // omits SEPA (settles over days, can charge back). Pure-RTB carts omit
      // payment_method_types → Stripe offers the Dashboard-enabled methods.
      ...(hasCustom
        ? { payment_method_types: CUSTOM_ORDER_PAYMENT_METHODS }
        : {}),
      ...(shippingOptions.length > 0
        ? { shipping_options: shippingOptions }
        : {}),
      phone_number_collection: { enabled: true },
      automatic_tax: { enabled: false },
      success_url: `${siteUrl}/order/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/order/cancelled?ref=${reference}`,
      metadata,
      payment_intent_data: { metadata },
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
