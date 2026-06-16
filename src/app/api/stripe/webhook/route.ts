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
import { sendEmail } from "@/lib/email";
import { renderJobOrder, type JobOrderLine } from "@/lib/email-templates";

// Single production address for now. The Hemptex / China split goes here
// once owner confirms the second destination — see skills/jobOrderEmail.md.
const PRODUCTION_EMAIL = "okapokafernado@gmail.com";

// Default Ship-To block on Job Orders. Mirrors the reference PDF.
const SHIP_TO = {
  name: "Production Partner",
  company: "Better Flags",
  address: "Dokkum, NL",
  phone: "+31 85 2033 509",
  email: "niek@betterflags.eu",
};

export const runtime = "nodejs";
// Webhook routes must NOT be cached.
export const dynamic = "force-dynamic";

const TURNAROUND_DAYS = {
  standard: 14,
  express: 3,
};

type StoredCustomItem = {
  kind: "custom";
  flagSlug: string;
  flagName: string;
  quantity: number;
  unitAmount: number;
  currency: string;
  selections: {
    model: { id: string; name: string } | null;
    size: { id: string; name: string } | null;
    pricing: { id: string; name: string; quantity?: number } | null;
    configuration: { id: string; name: string } | null;
    accessories: { id: string; name: string; quantity?: number }[];
    delivery: { id: string; name: string };
    designService: { id: string; name: string; price?: number } | null;
  };
  totals: {
    subtotal: number;
    deliveryPrice: number;
    designPrice: number;
    total: number;
  };
  design: { url: string; name: string } | null;
};

type StoredItem =
  | { kind: "rtb" }
  | StoredCustomItem;

function isCustomItem(item: unknown): item is StoredCustomItem {
  return (
    !!item &&
    typeof item === "object" &&
    (item as { kind?: string }).kind === "custom"
  );
}

/**
 * Pick a human-readable production route label for the Job Order.
 * Resolution order matches the configurator (`resolveModule()` in
 * pricing-modules.ts): material first, then CiCLO delivery routing.
 *
 * Falls back to a generic label when selections are missing — we'd rather
 * email production a "(unknown)" tag than skip the dispatch entirely.
 */
function productionRouteLabel(item: StoredCustomItem): string {
  const material = item.selections.designService?.name || ""; // placeholder
  // Material lives on selections.material in newer cart shapes; older
  // entries don't carry it, so we infer from the delivery option name.
  const materialFromSelections =
    (item.selections as { material?: { name?: string } | null }).material?.name ?? "";
  const m = (materialFromSelections || material).toLowerCase();
  const delivery = (item.selections.delivery?.name ?? "").toLowerCase();

  if (m.includes("hemptex")) return "MODULE 3: HEMPTEX® NETHERLANDS";
  if (delivery.includes("interflag") || delivery.includes("5 day"))
    return "MODULE 2: INTERFLAG (CiCLO® MADE IN NL)";
  return "MODULE 1: MADE IN CHINA (CiCLO®)";
}

function targetDeliveryFromRoute(route: string, now: Date): string {
  const days = route.startsWith("MODULE 2") ? 7 : 21;
  const dt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function finishingDescription(item: StoredCustomItem): string {
  const parts: string[] = [];
  const config = item.selections.configuration?.name;
  if (config) parts.push(`Config: ${config}`);
  if (item.selections.accessories.length > 0) {
    parts.push(
      `Accessories: ${item.selections.accessories
        .map((a) => `${a.name} ×${a.quantity ?? 1}`)
        .join(", ")}`,
    );
  }
  return parts.join(" · ");
}

/**
 * Send one Job Order email per paid order, covering every custom line.
 * Failure to send is logged but does not throw — production email is a
 * notification, not a blocker for the order being marked paid.
 */
async function sendJobOrderEmail(
  reference: string,
  customItems: StoredCustomItem[],
) {
  if (customItems.length === 0) return;

  const now = new Date();
  // All lines in a single order share a production route. Pick from the
  // first line; a mixed-route cart is unusual and shows the dominant route.
  const route = productionRouteLabel(customItems[0]);

  const lines: JobOrderLine[] = customItems.map((c) => ({
    sku:
      ((c as { catalogSku?: string }).catalogSku as string | undefined) ?? "—",
    flagName: `${c.flagName}${c.selections.model?.name ? ` (${c.selections.model.name})` : ""}`,
    finishing: finishingDescription(c) || "Standard finishing.",
    dimensions: c.selections.size?.name ?? "—",
    quantity: c.selections.pricing?.quantity ?? c.quantity,
    designUrl: c.design?.url ?? null,
    designFilename: c.design?.name ?? null,
  }));

  const dateIssued = now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const { subject, html } = renderJobOrder({
    poNumber: reference,
    dateIssued,
    targetDelivery: targetDeliveryFromRoute(route, now),
    productionRoute: route,
    shippingTerms: "DDU (Duty Unpaid)",
    shipTo: SHIP_TO,
    lines,
    notes: [
      route.includes("HEMPTEX")
        ? "Material Constraints: Use ONLY 140GSM Hemptex natural hemp fabric. No substitutions."
        : "Material Constraints: Use specified CiCLO® biodegradable polyester per route.",
      "Finishing Rules: Follow per-line finishing notes exactly. Flag any deviation back to operations.",
      `Packaging: Label all boxes clearly with Order: ${reference}.`,
    ],
  });

  const res = await sendEmail({
    to: PRODUCTION_EMAIL,
    subject,
    html,
    replyTo: "contact@betterflags.eu",
  });
  if (!res.ok) {
    console.error(`[webhook] Job Order email failed for ${reference}:`, res.error);
  }
}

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

    // Fan out custom-flag lines to Intervlag. We use the metadata flag set
    // at checkout-creation time as a cheap gate — pure ready-to-buy orders
    // skip the lookup entirely.
    if (session.metadata?.has_custom === "1") {
      const { data: orderRow, error: orderErr } = await supabase
        .from("stripe_orders")
        .select("items")
        .eq("reference", reference)
        .maybeSingle();
      if (orderErr) {
        console.warn(
          `webhook: could not load stripe_orders.items for ${reference}: ${orderErr.message}`,
        );
      }
      const items = (orderRow?.items ?? []) as StoredItem[];
      const customs = items.filter(isCustomItem);

      // Email the Job Order to production. Send is best-effort: a failure
      // here logs but does not block the order from being marked paid.
      try {
        await sendJobOrderEmail(reference, customs);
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
