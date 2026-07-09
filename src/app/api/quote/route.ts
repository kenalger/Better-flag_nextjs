import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { buildSkuParts, formatSku } from "@/lib/intervlag-skus";
import {
  buildIntervlagXml,
  pickShippingMethod,
  type IntervlagOrder,
} from "@/lib/intervlag-xml";

const DESIGN_BUCKET = "design-uploads";

type Selection = {
  type:
    | "model"
    | "size"
    | "pricing"
    | "configuration"
    | "accessory"
    | "delivery"
    | "design";
  id: string;
  name: string;
  price?: number;
  quantity?: number;
};

type QuotePayload = {
  flagSlug: string;
  flagName: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    company?: string;
    streetName?: string;
    houseNumber?: string;
    addition?: string;
    postalCode?: string;
    city?: string;
    country?: string;
  };
  selections: {
    model?: Selection | null;
    size?: Selection | null;
    pricing?: Selection | null;
    configuration?: Selection | null;
    accessories?: Selection[];
    delivery: Selection;
    designService?: Selection | null;
  };
  totals: {
    subtotal: number;
    deliveryPrice: number;
    designPrice?: number;
    total: number;
    itemCount: number;
  };
};

const FALLBACK_ADDRESS = {
  streetName: "Ronde Tocht",
  houseNumber: "11",
  postalCode: "1507 CC",
  city: "Amsterdam",
  country: "Netherlands",
};

const TURNAROUND_DAYS = {
  standard: 14,
  express: 3,
};

const ALLOWED_DESIGN_TYPES = new Set([
  "application/pdf",
  "application/postscript", // .ai, .eps
  "image/vnd.adobe.photoshop",
  "image/png",
  "image/jpeg",
]);
const MAX_DESIGN_BYTES = 80 * 1024 * 1024; // 80 MB per Intervlag spec

async function ensureBucket(supabase: ReturnType<typeof createSupabaseAdminClient>) {
  // Idempotent: if the bucket already exists this is a no-op.
  const { data: buckets } = await supabase.storage.listBuckets();
  if (buckets?.some((b) => b.name === DESIGN_BUCKET)) return;
  await supabase.storage.createBucket(DESIGN_BUCKET, {
    public: true,
    fileSizeLimit: MAX_DESIGN_BYTES,
  });
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const payloadJson = formData.get("payload");
  if (typeof payloadJson !== "string") {
    return NextResponse.json({ error: "Missing 'payload' field" }, { status: 400 });
  }

  let body: QuotePayload;
  try {
    body = JSON.parse(payloadJson) as QuotePayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON in 'payload'" }, { status: 400 });
  }

  if (!body.customer?.name || !body.customer?.email || !body.customer?.phone) {
    return NextResponse.json(
      { error: "Missing required customer fields (name, email, phone)" },
      { status: 400 },
    );
  }
  if (!body.selections?.pricing) {
    return NextResponse.json(
      { error: "No quantity tier selected" },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdminClient();
  const reference = `BF-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;

  // ----- Optional design file upload -----
  let designUrl = "";
  const designField = formData.get("design");
  if (designField instanceof File && designField.size > 0) {
    if (designField.size > MAX_DESIGN_BYTES) {
      return NextResponse.json(
        { error: `Design file is larger than ${MAX_DESIGN_BYTES / 1024 / 1024} MB` },
        { status: 400 },
      );
    }
    if (
      designField.type &&
      !ALLOWED_DESIGN_TYPES.has(designField.type) &&
      // Some browsers report empty type for .ai/.eps — fall back to extension.
      !/\.(pdf|ai|eps|png|jpe?g)$/i.test(designField.name)
    ) {
      return NextResponse.json(
        { error: `Unsupported design file type: ${designField.type || designField.name}` },
        { status: 400 },
      );
    }

    try {
      await ensureBucket(supabase);
    } catch (err) {
      // Non-fatal — bucket may already exist with stricter perms.
      console.warn("ensureBucket failed:", err);
    }
    const safeName = designField.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
    const path = `${reference}/${safeName}`;
    const { error: uploadErr } = await supabase.storage
      .from(DESIGN_BUCKET)
      .upload(path, designField, {
        contentType: designField.type || "application/octet-stream",
        upsert: true,
      });
    if (uploadErr) {
      return NextResponse.json(
        { error: `Design upload failed: ${uploadErr.message}` },
        { status: 500 },
      );
    }
    const { data: pub } = supabase.storage.from(DESIGN_BUCKET).getPublicUrl(path);
    designUrl = pub.publicUrl;
  }

  // ----- Build the Intervlag SKU + XML -----
  const turnaround =
    body.selections.delivery.id === "express"
      ? TURNAROUND_DAYS.express
      : TURNAROUND_DAYS.standard;

  const skuParts = buildSkuParts({
    flagSlug: body.flagSlug,
    sizeName: body.selections.size?.name ?? null,
    quantity: body.selections.pricing.quantity ?? 1,
    configurationName: body.selections.configuration?.name ?? null,
    accessoryNames: (body.selections.accessories ?? []).map((a) => a.name),
    turnaroundDays: turnaround,
  });
  const sku = formatSku(skuParts);

  const country = body.customer.country ?? FALLBACK_ADDRESS.country;
  const order: IntervlagOrder = {
    reference,
    items: [
      {
        productionItemNumber: 1,
        sku,
        quantity: body.selections.pricing.quantity ?? 1,
        brandtag: true,
        designPdfUrl: designUrl,
        designReferenceLabel: `${body.flagName} – ${body.selections.model?.name ?? ""}`.trim(),
      },
    ],
    shippingMethod: pickShippingMethod({
      deliveryChoice: body.selections.delivery.id,
      country,
    }),
    packagingType: "NEUTRAL",
    address: {
      companyName: body.customer.company,
      contactPerson: body.customer.name,
      email: body.customer.email,
      phone: body.customer.phone,
      streetName: body.customer.streetName ?? FALLBACK_ADDRESS.streetName,
      houseNumber: body.customer.houseNumber ?? FALLBACK_ADDRESS.houseNumber,
      addition: body.customer.addition,
      postalCode: body.customer.postalCode ?? FALLBACK_ADDRESS.postalCode,
      city: body.customer.city ?? FALLBACK_ADDRESS.city,
      country,
    },
  };

  const xml = buildIntervlagXml(order);

  const { error } = await supabase.from("intervlag_orders").insert({
    reference,
    flag_slug: body.flagSlug,
    flag_name: body.flagName,
    customer_name: body.customer.name,
    customer_email: body.customer.email,
    customer_phone: body.customer.phone,
    customer_company: body.customer.company ?? null,
    delivery_choice: body.selections.delivery.id,
    selections: {
      ...body.selections,
      designUrl: designUrl || null,
    },
    totals: body.totals,
    xml_content: xml,
    status: "pending",
  });

  if (error) {
    return NextResponse.json(
      { error: `Failed to store order: ${error.message}` },
      { status: 500 },
    );
  }

  return NextResponse.json({
    reference,
    sku,
    xml,
    deliveryMethod: order.shippingMethod,
    designUrl: designUrl || null,
  });
}
