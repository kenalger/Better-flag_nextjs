import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { buildSkuParts, formatSku } from "@/lib/intervlag-skus";
import {
  buildIntervlagXml,
  pickShippingMethod,
  type IntervlagOrder,
} from "@/lib/intervlag-xml";
import {
  sendJobOrderEmail,
  isCustomItem,
  type StoredCustomItem,
} from "@/lib/job-order";
import {
  sendCustomerInvoiceEmail,
  type InvoiceSnapshotItem,
} from "@/lib/customer-invoice";
import {
  sendInvoiceEmail,
  nextProvisionalInvoiceNumber,
} from "@/lib/invoice-issue";
import type { QuotationOrder } from "@/lib/quotation";
import type { PaymentState } from "@/lib/quotation-pdf";

/** dd-mm-yyyy for the "paid on" line. */
function ddmmyyyy(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${d.getFullYear()}`;
}

export const runtime = "nodejs";
// Webhook routes must NOT be cached.
export const dynamic = "force-dynamic";

const TURNAROUND_DAYS = {
  standard: 14,
  express: 3,
};

type StoredItem =
  | { kind: "rtb" }
  | StoredCustomItem;

/**
 * Build + persist an Intervlag order row for a single paid custom-flag line.
 * Mirrors the equivalent block in `/api/quote` so the production pipeline
 * stays unchanged — only the trigger moves from quote-submission to
 * checkout-completion.
 */
async function dispatchCustomToIntervlag(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  orderReference: string,
  index: number,
  item: StoredCustomItem,
  session: Stripe.Checkout.Session,
  companyName: string | null,
): Promise<{ reference: string; xml: string }> {
  const turnaround =
    item.selections.delivery.id === "express"
      ? TURNAROUND_DAYS.express
      : TURNAROUND_DAYS.standard;

  const skuParts = buildSkuParts({
    flagSlug: item.flagSlug,
    sizeName: item.selections.size?.name ?? null,
    quantity: item.selections.pricing?.quantity ?? item.quantity,
    configurationName: item.selections.configuration?.name ?? null,
    accessoryNames: item.selections.accessories.map(
      (a) => `${a.name} ×${a.quantity ?? 1}`,
    ),
    turnaroundDays: turnaround,
  });
  const sku = formatSku(skuParts);

  // Each cart line gets its own intervlag reference suffix so multi-item
  // orders are individually addressable.
  const reference = `${orderReference}-${index + 1}`;

  // Stripe API 2026-04-22 moved shipping_details under collected_information;
  // billing address still lives on customer_details.
  const ship = session.collected_information?.shipping_details ?? null;
  const cust = session.customer_details ?? null;
  const address = ship?.address ?? cust?.address ?? null;
  const country = address?.country ?? "NL";
  const contactName = ship?.name ?? cust?.name ?? "";
  const email = cust?.email ?? "";
  const phone = cust?.phone ?? "";

  const order: IntervlagOrder = {
    reference,
    items: [
      {
        productionItemNumber: 1,
        sku,
        quantity: item.selections.pricing?.quantity ?? item.quantity,
        brandtag: true,
        designPdfUrl: item.design?.url ?? "",
        designReferenceLabel: `${item.flagName} – ${
          item.selections.model?.name ?? ""
        }`.trim(),
      },
    ],
    shippingMethod: pickShippingMethod({
      deliveryChoice: item.selections.delivery.id,
      country,
    }),
    packagingType: "NEUTRAL",
    address: {
      companyName: companyName ?? undefined,
      contactPerson: contactName,
      email,
      phone,
      streetName: address?.line1 ?? "",
      houseNumber: "",
      addition: address?.line2 ?? undefined,
      postalCode: address?.postal_code ?? "",
      city: address?.city ?? "",
      country,
    },
  };

  const xml = buildIntervlagXml(order);

  // Upsert (not insert) keyed on the unique `reference` so a duplicate webhook
  //
  // Returns the built XML + reference so the caller can attach it to the R4
  // production email — the DB upsert stays the audit trail either way.
  // delivery — or a re-run of fulfilOrder — can never produce a second
  // Intervlag dispatch for the same line. `ignoreDuplicates` makes the second
  // attempt a no-op rather than a 23505 error. Belt-and-suspenders with the
  // status compare-and-set guard in fulfilOrder(). See migration 0004 +
  // skills/stripe_integration.md §4.3.
  await supabase.from("intervlag_orders").upsert(
    {
      reference,
      flag_slug: item.flagSlug,
      flag_name: item.flagName,
      customer_name: contactName,
      customer_email: email,
      customer_phone: phone,
      customer_company: companyName,
      delivery_choice: item.selections.delivery.id,
      selections: {
        ...item.selections,
        designUrl: item.design?.url ?? null,
      },
      totals: item.totals,
      xml_content: xml,
      status: "paid",
    },
    { onConflict: "reference", ignoreDuplicates: true },
  );

  return { reference, xml };
}

/**
 * Email the Job Order to production + dispatch each custom line to Intervlag.
 * Idempotent at the Intervlag layer (upsert on the unique reference). Extracted
 * so both the pay-now fulfilment path (fulfilOrder) and the pay-by-invoice
 * "paid later" path (markInvoicePaid, 4.4) dispatch identically.
 */
async function dispatchCustomLines(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  reference: string,
  customs: StoredCustomItem[],
  session: Stripe.Checkout.Session,
  companyName: string | null,
) {
  if (customs.length === 0) return;

  // Dispatch each custom line to Intervlag FIRST — this both persists the
  // audit-trail row (idempotent upsert) and hands back the built XML so R4
  // orders can attach it to the production email below. Sequential so a single
  // failure logs cleanly; the loop continues so other items still persist.
  const xmlAttachments: { ref: string; xml: string }[] = [];
  for (let i = 0; i < customs.length; i++) {
    try {
      const dispatched = await dispatchCustomToIntervlag(
        supabase,
        reference,
        i,
        customs[i],
        session,
        companyName,
      );
      xmlAttachments.push({ ref: dispatched.reference, xml: dispatched.xml });
    } catch (err) {
      console.error(
        `webhook: Intervlag dispatch failed for ${reference}#${i + 1}:`,
        err,
      );
    }
  }

  // Email the Job Order to production (best-effort). Ship-To resolves in
  // priority order: session shipping → attached Customer shipping →
  // customer_details (billing) fallback. The route config inside
  // sendJobOrderEmail decides the recipient and whether the XML attachments
  // ride along (R4 only) — R1/R5 ignore them.
  try {
    const joShip = session.collected_information?.shipping_details ?? null;
    const joCust = session.customer_details ?? null;
    let custShip: Stripe.Customer["shipping"] | null = null;
    const customerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id ?? null;
    if (!joShip && customerId) {
      try {
        const c = await getStripe().customers.retrieve(customerId);
        if (!("deleted" in c)) custShip = c.shipping ?? null;
      } catch (err) {
        console.error(
          `webhook: customer retrieve failed for Job Order ${reference}:`,
          err,
        );
      }
    }
    const joAddr =
      joShip?.address ?? custShip?.address ?? joCust?.address ?? null;
    const joAddressLine = [
      joAddr?.line1,
      joAddr?.line2,
      [joAddr?.city, joAddr?.state, joAddr?.postal_code]
        .filter(Boolean)
        .join(", "),
      joAddr?.country,
    ]
      .filter((l) => l && String(l).trim())
      .join(", ");
    await sendJobOrderEmail(
      reference,
      customs,
      {
        name: joShip?.name ?? custShip?.name ?? joCust?.name ?? null,
        company: companyName,
        address: joAddressLine,
        phone: custShip?.phone ?? joCust?.phone ?? null,
        email: joCust?.email ?? null,
      },
      xmlAttachments,
    );
  } catch (err) {
    console.error(`webhook: Job Order email failed for ${reference}:`, err);
  }
}

/**
 * Run the paid-order side effects exactly once: flip the order to `paid`
 * (idempotent compare-and-set), email the customer invoice (every order), and
 * for custom orders email the Job Order + dispatch each line to Intervlag.
 *
 * Called from two triggers — `checkout.session.completed` (synchronous methods,
 * already paid) and `checkout.session.async_payment_succeeded` (delayed methods
 * once funds clear). The status guard ensures a duplicate/second trigger does
 * NOT re-send emails or re-dispatch to production. See
 * skills/stripe_integration.md §4.
 */
async function fulfilOrder(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  session: Stripe.Checkout.Session,
  reference: string,
  request: Request,
) {
  const intentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  // Idempotency guard: atomically flip to `paid` ONLY if not already paid.
  // Postgres locks the row for the UPDATE, so two concurrent deliveries can't
  // both claim it — the second matches zero rows and bails before any side
  // effect runs.
  const { data: claimed, error: claimErr } = await supabase
    .from("stripe_orders")
    .update({
      status: "paid",
      stripe_payment_intent_id: intentId,
      customer_email: session.customer_details?.email ?? null,
      customer_name: session.customer_details?.name ?? null,
    })
    .eq("reference", reference)
    .neq("status", "paid")
    .select("reference");
  if (claimErr) {
    console.warn(
      `webhook: paid update failed for ${reference}: ${claimErr.message}`,
    );
  }
  if (!claimed || claimed.length === 0) {
    console.log(
      `webhook: ${reference} already fulfilled (or update failed); skipping side effects.`,
    );
    return;
  }

  // Load the order snapshot once — used by both the customer invoice
  // (every order) and the custom-flag → Intervlag dispatch (custom only).
  const { data: orderRow, error: orderErr } = await supabase
    .from("stripe_orders")
    .select(
      "items, amount_total_cents, currency, is_business, company_name, invoice_number",
    )
    .eq("reference", reference)
    .maybeSingle();
  if (orderErr) {
    console.warn(
      `webhook: could not load stripe_orders for ${reference}: ${orderErr.message}`,
    );
  }
  const items = (orderRow?.items ?? []) as StoredItem[];

  // Email the customer their order confirmation / invoice — every order
  // (RTB or custom). Best-effort: a failure logs but never blocks the
  // paid update or the production dispatch.
  try {
    const ship = session.collected_information?.shipping_details ?? null;
    const cust = session.customer_details ?? null;
    const address = ship?.address ?? cust?.address ?? null;
    const shipTo = [
      ship?.name ?? cust?.name ?? "",
      address?.line1 ?? "",
      address?.line2 ?? "",
      [address?.city, address?.state, address?.postal_code]
        .filter(Boolean)
        .join(", "),
      address?.country ?? "",
    ]
      .filter((l) => l && l.trim())
      .join("\n");
    const meta = session.metadata ?? {};
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
      new URL(request.url).origin;

    // Business order (spec §7): the receipt carries a PAID Moneybird invoice PDF
    // instead of the purple receipt PDF. Assign a provisional invoice number if
    // one isn't set, and stamp the order paid.
    let invoiceCtx: { number: string; paymentState: PaymentState } | undefined;
    if (orderRow?.is_business) {
      const now = new Date();
      let invoiceNumber = orderRow.invoice_number;
      if (!invoiceNumber) {
        invoiceNumber = await nextProvisionalInvoiceNumber(supabase, now);
        await supabase
          .from("stripe_orders")
          .update({
            invoice_number: invoiceNumber,
            financial_status: "paid",
            paid_at: now.toISOString(),
          })
          .eq("reference", reference);
      }
      const method =
        (session.payment_method_types && session.payment_method_types[0]) ||
        "card";
      invoiceCtx = {
        number: invoiceNumber,
        paymentState: { kind: "paid", paidOn: ddmmyyyy(now), method },
      };
    }

    await sendCustomerInvoiceEmail({
      reference,
      customerEmail: cust?.email ?? null,
      customerName: cust?.name ?? null,
      shipTo,
      items: items as unknown as InvoiceSnapshotItem[],
      currency: (orderRow?.currency as string) ?? "EUR",
      totalCents: (orderRow?.amount_total_cents as number) ?? 0,
      shippingCents: Math.round(Number(meta.shipping_eur ?? 0) * 100),
      shippingKind: meta.shipping_kind ?? "fixed",
      zone: Number(meta.shipping_zone ?? 3),
      totalWeightGrams: Number(meta.total_weight_grams ?? 0),
      siteUrl,
      invoice: invoiceCtx ?? null,
    });
  } catch (err) {
    console.error(
      `webhook: customer invoice email failed for ${reference}:`,
      err,
    );
  }

  // Fan out custom-flag lines to Intervlag. We use the metadata flag set
  // at checkout-creation time as a cheap gate — pure ready-to-buy orders
  // skip the lookup entirely.
  if (session.metadata?.has_custom === "1") {
    await dispatchCustomLines(
      supabase,
      reference,
      items.filter(isCustomItem),
      session,
      orderRow?.company_name ?? null,
    );
  }
}

/**
 * Pay-by-invoice "paid later" path (Phase 4.4): a customer paid the invoice's
 * Stripe Payment Link. Flip the `invoiced` order to `paid` + stamp `paid_at`
 * (idempotent compare-and-set), re-issue the invoice PDF marked PAID (spec §7 —
 * a paid doc must never look unpaid), and dispatch any custom lines to
 * production. Reuses the same idempotency + dispatch as the pay-now path.
 */
async function markInvoicePaid(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  session: Stripe.Checkout.Session,
  reference: string,
) {
  const intentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;
  const now = new Date();
  const paidAt = now.toISOString();

  const { data: claimed, error: claimErr } = await supabase
    .from("stripe_orders")
    .update({
      status: "paid",
      financial_status: "paid",
      paid_at: paidAt,
      stripe_payment_intent_id: intentId,
    })
    .eq("reference", reference)
    .neq("status", "paid")
    .select(
      "items, amount_total_cents, currency, customer_email, customer_name, company_name, invoice_number, created_at",
    );
  if (claimErr) {
    console.warn(
      `webhook: invoice paid update failed for ${reference}: ${claimErr.message}`,
    );
    return;
  }
  if (!claimed || claimed.length === 0) {
    console.log(`webhook: invoice ${reference} already paid; skipping side effects.`);
    return;
  }
  const row = claimed[0];
  const items = (row.items ?? []) as StoredItem[];
  const invoiceNumber = row.invoice_number ?? reference;
  const currency = row.currency ?? "EUR";
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const paidOn = `${dd}-${mm}-${now.getFullYear()}`;
  const method =
    (session.payment_method_types && session.payment_method_types[0]) || "online";

  // Re-issue the invoice PDF marked PAID.
  try {
    const order: QuotationOrder = {
      reference,
      quoteNumber: invoiceNumber,
      items,
      currency,
      customer_name: row.customer_name,
      customer_email: row.customer_email,
      amount_total_cents: row.amount_total_cents,
      created_at: row.created_at,
    };
    await sendInvoiceEmail({
      order,
      customerEmail: row.customer_email ?? session.customer_details?.email ?? "",
      customerName: row.customer_name,
      invoiceNumber,
      amountTotal: (row.amount_total_cents ?? 0) / 100,
      currency,
      paymentState: { kind: "paid", paidOn, method },
    });
  } catch (err) {
    console.error(`webhook: PAID invoice re-issue failed for ${reference}:`, err);
  }

  // Dispatch any custom lines now that the invoice is settled.
  await dispatchCustomLines(
    supabase,
    reference,
    items.filter(isCustomItem),
    session,
    row.company_name ?? null,
  );
}

/**
 * Build a minimal Checkout.Session-shaped object from a paid PaymentIntent + the
 * persisted order, so the embedded Payment Element flow (spec §5) can reuse the
 * existing session-based `fulfilOrder` / dispatch without a risky refactor. A
 * PaymentIntent (unlike a Session) doesn't carry the address back, so we source
 * it from the order's `ship_to` pseudo-line + customer columns.
 */
function syntheticSessionFromOrder(
  intent: Stripe.PaymentIntent,
  items: StoredItem[],
  email: string | null,
  name: string | null,
): Stripe.Checkout.Session {
  const st = (
    items as Array<{
      kind?: string;
      fullName?: string | null;
      street?: string | null;
      city?: string | null;
      state?: string | null;
      zip?: string | null;
      country?: string | null;
    }>
  ).find((i) => i.kind === "ship_to");
  const address = st
    ? {
        line1: st.street ?? null,
        line2: null,
        city: st.city ?? null,
        state: st.state ?? null,
        postal_code: st.zip ?? null,
        country: st.country ?? null,
      }
    : null;
  const contactName = name ?? st?.fullName ?? null;
  return {
    payment_intent: intent.id,
    payment_status: "paid",
    customer: null,
    metadata: intent.metadata ?? {},
    customer_details: {
      email: email ?? intent.receipt_email ?? null,
      name: contactName,
      phone: null,
      address,
    },
    collected_information: {
      shipping_details: st ? { name: contactName, address } : null,
    },
  } as unknown as Stripe.Checkout.Session;
}

/**
 * Stripe webhook endpoint.
 * - Verifies the signature using STRIPE_WEBHOOK_SECRET.
 * - On `checkout.session.completed`:
 *     · payment_status `paid` (cards/wallets) → fulfilOrder() now.
 *     · payment_status `unpaid` (delayed methods: iDEAL/Bancontact/SEPA/Klarna)
 *       → hold as `processing_payment`, fulfil later on async confirmation.
 * - On `checkout.session.async_payment_succeeded` → fulfilOrder() (delayed
 *   payment cleared).
 * - On `checkout.session.async_payment_failed` / `.expired` → mark failed/expired.
 * fulfilOrder() marks the row paid (idempotent), emails the customer invoice
 * (every order), and for custom orders emails the Job Order + dispatches each
 * line to Intervlag. See skills/stripe_integration.md §4.
 *
 * Configure in Stripe Dashboard → Developers → Webhooks:
 *   URL:    https://<your-domain>/api/stripe/webhook
 *   Events: checkout.session.completed, checkout.session.async_payment_succeeded,
 *           checkout.session.async_payment_failed, checkout.session.expired
 *   Save the signing secret into STRIPE_WEBHOOK_SECRET.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured" },
      { status: 500 },
    );
  }

  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }
  const raw = await request.text();

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(raw, sig, secret);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Invalid signature: ${err.message}`
            : "Invalid signature",
      },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdminClient();

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const reference = session.client_reference_id ?? session.metadata?.reference;
    if (!reference) {
      return NextResponse.json({ received: true, ignored: "no reference" });
    }

    // Synchronous methods (cards, wallets) arrive here already paid → fulfil
    // now. Delayed-notification methods (iDEAL, Bancontact, SEPA, Klarna)
    // arrive "unpaid": hold the order in `processing_payment` and wait for
    // checkout.session.async_payment_succeeded before fulfilling (no invoice,
    // no Job Order, no Intervlag dispatch yet). See
    // skills/stripe_integration.md §4.
    if (
      session.payment_status === "paid" ||
      session.payment_status === "no_payment_required"
    ) {
      // A pay-by-invoice order being paid (via its Payment Link) takes the
      // "paid later" path: mark paid + re-issue the PAID invoice (4.4). Pay-now
      // orders (financial_status null) take the normal fulfilment path.
      const { data: existing } = await supabase
        .from("stripe_orders")
        .select("financial_status")
        .eq("reference", reference)
        .maybeSingle();
      if (existing?.financial_status === "invoiced") {
        await markInvoicePaid(supabase, session, reference);
      } else {
        await fulfilOrder(supabase, session, reference, request);
      }
    } else {
      const intentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id ?? null;
      await supabase
        .from("stripe_orders")
        .update({
          status: "processing_payment",
          stripe_payment_intent_id: intentId,
          customer_email: session.customer_details?.email ?? null,
          customer_name: session.customer_details?.name ?? null,
        })
        .eq("reference", reference)
        .neq("status", "paid");
      console.log(
        `webhook: ${reference} payment_status=${session.payment_status} → processing_payment (awaiting async confirmation)`,
      );
    }
  } else if (event.type === "checkout.session.async_payment_succeeded") {
    // A delayed-notification payment cleared → fulfil exactly like a paid card.
    const session = event.data.object as Stripe.Checkout.Session;
    const reference =
      session.client_reference_id ?? session.metadata?.reference;
    if (reference) {
      await fulfilOrder(supabase, session, reference, request);
    }
  } else if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const reference = session.client_reference_id ?? session.metadata?.reference;
    if (reference) {
      await supabase
        .from("stripe_orders")
        .update({
          status: event.type === "checkout.session.expired" ? "expired" : "failed",
        })
        .eq("reference", reference);
    }
  } else if (event.type === "payment_intent.succeeded") {
    // Embedded Payment Element pay-now (spec §5). Only OUR pay-now intents carry
    // metadata.reference; an `invoiced` order here is a duplicate of the
    // Payment-Link `checkout.session.completed` event (handled above) — skip it.
    const intent = event.data.object as Stripe.PaymentIntent;
    const reference = intent.metadata?.reference;
    if (!reference) {
      return NextResponse.json({ received: true, ignored: "no reference" });
    }
    const { data: row } = await supabase
      .from("stripe_orders")
      .select("financial_status, items, customer_email, customer_name")
      .eq("reference", reference)
      .maybeSingle();
    if (!row || row.financial_status === "invoiced") {
      return NextResponse.json({ received: true });
    }
    const items = (row.items ?? []) as StoredItem[];
    const synthetic = syntheticSessionFromOrder(
      intent,
      items,
      row.customer_email,
      row.customer_name,
    );
    await fulfilOrder(supabase, synthetic, reference, request);
  } else if (event.type === "payment_intent.processing") {
    // Delayed-notification method via the Element (e.g. iDEAL) — hold until the
    // payment_intent.succeeded that follows.
    const intent = event.data.object as Stripe.PaymentIntent;
    const reference = intent.metadata?.reference;
    if (reference) {
      await supabase
        .from("stripe_orders")
        .update({ status: "processing_payment", stripe_payment_intent_id: intent.id })
        .eq("reference", reference)
        .neq("status", "paid");
    }
  } else if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const reference = intent.metadata?.reference;
    if (reference) {
      await supabase
        .from("stripe_orders")
        .update({ status: "failed" })
        .eq("reference", reference)
        .neq("status", "paid");
    }
  }

  return NextResponse.json({ received: true });
}
