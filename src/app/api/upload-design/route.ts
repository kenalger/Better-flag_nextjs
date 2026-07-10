import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Standalone design-file upload for the custom-flag "Add to Cart" flow.
 * Mirrors the upload step inside `/api/quote` so a design file can be
 * persisted up-front (when the line is added) instead of at quote
 * submission time. Returns a public URL the cart line can carry through
 * to Stripe checkout and the Intervlag dispatch in the webhook.
 */

const DESIGN_BUCKET = "design-uploads";
const ALLOWED_DESIGN_TYPES = new Set([
  "application/pdf",
  "application/postscript", // .ai, .eps
  "image/vnd.adobe.photoshop",
  "image/png",
  "image/jpeg",
]);
const MAX_DESIGN_BYTES = 80 * 1024 * 1024; // 80 MB per Intervlag spec

// Module-level guard: the listBuckets/createBucket round-trip only needs to run
// once per server process, not on every upload. Set after the first ensure so
// subsequent requests skip the extra Storage call. Behavior is otherwise
// identical (the bucket is created public with the same size limit).
let bucketEnsured = false;

async function ensureBucket(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
) {
  if (bucketEnsured) return;
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b) => b.name === DESIGN_BUCKET)) {
    await supabase.storage.createBucket(DESIGN_BUCKET, {
      public: true,
      fileSizeLimit: MAX_DESIGN_BYTES,
    });
  }
  bucketEnsured = true;
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data" },
      { status: 400 },
    );
  }

  const file = formData.get("design");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No design file" }, { status: 400 });
  }
  if (file.size > MAX_DESIGN_BYTES) {
    return NextResponse.json(
      { error: `Design file is larger than ${MAX_DESIGN_BYTES / 1024 / 1024} MB` },
      { status: 400 },
    );
  }
  if (
    file.type &&
    !ALLOWED_DESIGN_TYPES.has(file.type) &&
    !/\.(pdf|ai|eps|png|jpe?g)$/i.test(file.name)
  ) {
    return NextResponse.json(
      { error: `Unsupported design file type: ${file.type || file.name}` },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdminClient();
  try {
    await ensureBucket(supabase);
  } catch (err) {
    console.warn("ensureBucket failed:", err);
  }

  // Path uses a "cart-<ts>-<rand>" prefix so multiple in-flight cart adds
  // don't collide. The Intervlag XML is generated post-payment with a real
  // reference; we just need a stable URL for now.
  const folder = `cart-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const path = `${folder}/${safeName}`;
  const { error: uploadErr } = await supabase.storage
    .from(DESIGN_BUCKET)
    .upload(path, file, {
      contentType: file.type || "application/octet-stream",
      upsert: true,
    });
  if (uploadErr) {
    return NextResponse.json(
      { error: `Design upload failed: ${uploadErr.message}` },
      { status: 500 },
    );
  }
  const { data: pub } = supabase.storage.from(DESIGN_BUCKET).getPublicUrl(path);

  return NextResponse.json({ url: pub.publicUrl, name: file.name });
}
