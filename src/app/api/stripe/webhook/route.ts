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
) {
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
      companyName: undefined,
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

  await supabase.from("intervlag_orders").insert({
    reference,
    flag_slug: item.flagSlug,
    flag_name: item.flagName,
    customer_name: contactName,
    customer_email: email,
    customer_phone: phone,
    customer_company: null,
    delivery_choice: item.selections.delivery.id,
    selections: {
      ...item.selections,
      designUrl: item.design?.url ?? null,
    },
    totals: item.totals,
    xml_content: xml,
    status: "paid",
  });
}

/**
 * Stripe webhook endpoint.
 * - Verifies the signature using STRIPE_WEBHOOK_SECRET.
 * - On `checkout.session.completed`, marks the matching `stripe_orders`
 *   row as paid, stores the customer's email/name + payment intent id,
 *   and (when `metadata.has_custom === "1"`) dispatches each custom-flag
 *   line item to Intervlag.
 *
 * Configure in Stripe Dashboard → Developers → Webhooks:
 *   URL:       https://<your-domain>/api/stripe/webhook
 *   Events:    checkout.session.completed, checkout.session.expired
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
    await supabase
      .from("stripe_orders")
      .update({
        status: "paid",
        stripe_payment_intent_id:
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null,
        customer_email: session.customer_details?.email ?? null,
        customer_name: session.customer_details?.name ?? null,
      })
      .eq("reference", reference);

    // Load the order snapshot once — used by both the customer invoice
    // (every order) and the custom-flag → Intervlag dispatch (custom only).
    const { data: orderRow, error: orderErr } = await supabase
      .from("stripe_orders")
      .select("items, amount_total_cents, currency")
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
      await sendCustomerInvoiceEmail({
        reference,
        customerEmail: cust?.email ?? null,
        customerName: cust?.name ?? null,
        shipTo,
        items: items as unknown as InvoiceSnapshotItem[],
        currency: (orderRow?.currency as string) ?? "EUR",
        totalCents: (orderRow?.amount_total_cents as number) ?? 0,
        shippingCents: Math.round(
          Number(meta.shipping_eur ?? 0) * 100,
        ),
        shippingKind: meta.shipping_kind ?? "fixed",
        zone: Number(meta.shipping_zone ?? 3),
        totalWeightGrams: Number(meta.total_weight_grams ?? 0),
        siteUrl,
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
      const customs = items.filter(isCustomItem);

      // Email the Job Order to production. Send is best-effort: a failure
      // here logs but does not block the order from being marked paid. The
      // Ship-To block comes from the shopper's checkout shipping + contact
      // info (Stripe collected_information / customer_details), NOT a
      // hardcoded address.
      try {
        // Shipping address source of truth (Decision #2): the /checkout form
        // pre-fills it onto the Stripe Customer and shipping_address_collection
        // is OFF, so session.collected_information.shipping_details is usually
        // null. Resolve in priority order: session shipping → attached Customer
        // shipping → customer_details (billing) fallback.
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
        await sendJobOrderEmail(reference, customs, {
          name: joShip?.name ?? custShip?.name ?? joCust?.name ?? null,
          address: joAddressLine,
          phone: custShip?.phone ?? joCust?.phone ?? null,
          email: joCust?.email ?? null,
        });
      } catch (err) {
        console.error(
          `webhook: Job Order email failed for ${reference}:`,
          err,
        );
      }

      // Dispatch sequentially so a single failure logs cleanly; the loop
      // continues so other items still get persisted.
      for (let i = 0; i < customs.length; i++) {
        try {
          await dispatchCustomToIntervlag(
            supabase,
            reference,
            i,
            customs[i],
            session,
          );
        } catch (err) {
          console.error(
            `webhook: Intervlag dispatch failed for ${reference}#${i + 1}:`,
            err,
          );
        }
      }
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
  }

  return NextResponse.json({ received: true });
}
