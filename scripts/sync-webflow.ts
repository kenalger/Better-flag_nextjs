/**
 * Webflow → Supabase sync.
 *
 * Run: `npm run sync` (uses tsx). Requires .env.local with:
 *   WEBFLOW_API_TOKEN, WEBFLOW_SITE_ID,
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 *
 * Pulls every shop collection from Webflow's Data API and upserts into Supabase
 * keyed by webflow_id. References (Categories MultiRef, Custom Flag option
 * collections) are resolved in a second pass after every base table is filled.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config as loadEnv } from "dotenv";
import type { Database } from "../src/lib/supabase/types";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

const WEBFLOW_API = "https://api.webflow.com/v2";
const TOKEN = required("WEBFLOW_API_TOKEN");
const SITE_ID = required("WEBFLOW_SITE_ID");
const SUPABASE_URL = required("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY = required("SUPABASE_SERVICE_ROLE_KEY");

const COLLECTIONS = {
  categories: "6964f128ced2499ff6859b4e",
  products: "6964f128ced2499ff6859b52",
  skus: "6964f128ced2499ff6859b53",
  customFlags: "6908cc7789b64681187f385e",
  customFlagSizes: "69aa855ac1aa540cd7be7776",
  customFlagPricings: "69aa8606c6f55c9420cbfba1",
  customFlagConfigs: "69aa8634eb8a922335749bee",
  customFlagModels: "69d784ef7d30ee7782b9259e",
  readyToBuy: "693661b442ecf187a2e1316d",
  accessories: "699c5f85cbd66ff535cf3f45",
  resources: "6925d55efe5d40b0ebaf9652",
  resourceCategories: "6925d648e2af3b00b611dcb7",
} as const;

type WebflowItem = {
  id: string;
  isArchived?: boolean;
  isDraft?: boolean;
  fieldData: Record<string, unknown>;
};

type WebflowImage = { url?: string; fileId?: string; alt?: string };
type WebflowPrice = { value?: number; unit?: string };

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

async function listAllItems(collectionId: string): Promise<WebflowItem[]> {
  const items: WebflowItem[] = [];
  const limit = 100;
  let offset = 0;
  while (true) {
    const res = await fetch(
      `${WEBFLOW_API}/collections/${collectionId}/items?limit=${limit}&offset=${offset}`,
      { headers: { Authorization: `Bearer ${TOKEN}`, accept: "application/json" } },
    );
    if (!res.ok) {
      throw new Error(`Webflow ${collectionId} ${res.status}: ${await res.text()}`);
    }
    const json = (await res.json()) as { items: WebflowItem[]; pagination?: { total: number } };
    items.push(...(json.items ?? []));
    if (!json.items || json.items.length < limit) break;
    offset += limit;
  }
  return items.filter((i) => !i.isArchived && !i.isDraft);
}

const imageUrl = (v: unknown): string | null =>
  v && typeof v === "object" && "url" in v ? ((v as WebflowImage).url ?? null) : null;

const imageUrls = (v: unknown): string[] =>
  Array.isArray(v)
    ? v
        .map((x) => (x && typeof x === "object" && "url" in x ? (x as WebflowImage).url : null))
        .filter((u): u is string => Boolean(u))
    : [];

const str = (v: unknown): string | null =>
  typeof v === "string" && v.length > 0 ? v : null;

const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

/**
 * Coerce a Webflow weight field to integer grams. The canonical storage
 * unit is grams (integer); see skills/unit_measurement.md. If editors
 * author in kg, divide outside this helper and pass the resulting number.
 * Returns null when the value is missing or non-numeric.
 */
const grams = (v: unknown): number | null => {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.round(v);
};

const bool = (v: unknown, fallback = false): boolean =>
  typeof v === "boolean" ? v : fallback;

const refIds = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const refId = (v: unknown): string | null => (typeof v === "string" ? v : null);

function categoryEnum(v: unknown): "flags" | "banners" | "accessories" | null {
  // Webflow Option fields return the option ID, but the API also exposes a
  // `name` lookup. We map by ID here against the schema.
  const map: Record<string, "flags" | "banners" | "accessories"> = {
    "207572f8326e151f262d8e8db66bed37": "flags",
    "96ed77c8786a3e722e3130c517347a45": "banners",
    "21d7f8d6dc4db252ac53e58438000f2d": "accessories",
  };
  return typeof v === "string" && map[v] ? map[v] : null;
}

// Dynamic table access defeats Supabase's typed query builder, so the helpers
// take an untyped client. Callers stay typed via the row shapes they pass in.
type DynamicClient = {
  from: (table: string) => {
    upsert: (rows: unknown, opts?: { onConflict?: string }) => {
      select: (cols: string) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
    insert: (rows: unknown) => Promise<{ error: { message: string } | null }>;
    delete: () => {
      eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
    };
  };
};

async function upsertBy<T extends { webflow_id: string }>(
  supabase: SupabaseClient<Database>,
  table: keyof Database["public"]["Tables"],
  rows: T[],
): Promise<Map<string, string>> {
  if (rows.length === 0) return new Map();
  const client = supabase as unknown as DynamicClient;
  const { data, error } = await client
    .from(table as string)
    .upsert(rows, { onConflict: "webflow_id" })
    .select("id, webflow_id");
  if (error) throw new Error(`upsert ${String(table)}: ${error.message}`);
  const map = new Map<string, string>();
  for (const row of (data ?? []) as { id: string; webflow_id: string }[]) {
    map.set(row.webflow_id, row.id);
  }
  return map;
}

async function replaceJunction(
  supabase: SupabaseClient<Database>,
  table: keyof Database["public"]["Tables"],
  parentColumn: string,
  childColumn: string,
  parentId: string,
  childIds: string[],
) {
  const client = supabase as unknown as DynamicClient;
  const { error: delErr } = await client
    .from(table as string)
    .delete()
    .eq(parentColumn, parentId);
  if (delErr) throw new Error(`clear ${String(table)}: ${delErr.message}`);
  if (childIds.length === 0) return;
  const rows = childIds.map((cid) => ({ [parentColumn]: parentId, [childColumn]: cid }));
  const { error: insErr } = await client.from(table as string).insert(rows);
  if (insErr) throw new Error(`insert ${String(table)}: ${insErr.message}`);
}

async function main() {
  const supabase = createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false },
  });

  console.log("→ fetching Webflow collections…");
  const [
    categories,
    products,
    skus,
    customFlags,
    cfSizes,
    cfPricings,
    cfConfigs,
    cfModels,
    readyToBuy,
    accessories,
    resources,
    resourceCategories,
  ] = await Promise.all([
    listAllItems(COLLECTIONS.categories),
    listAllItems(COLLECTIONS.products),
    listAllItems(COLLECTIONS.skus),
    listAllItems(COLLECTIONS.customFlags),
    listAllItems(COLLECTIONS.customFlagSizes),
    listAllItems(COLLECTIONS.customFlagPricings),
    listAllItems(COLLECTIONS.customFlagConfigs),
    listAllItems(COLLECTIONS.customFlagModels),
    listAllItems(COLLECTIONS.readyToBuy),
    listAllItems(COLLECTIONS.accessories),
    listAllItems(COLLECTIONS.resources),
    listAllItems(COLLECTIONS.resourceCategories),
  ]);

  console.log(
    `  categories=${categories.length} products=${products.length} skus=${skus.length}`,
  );
  console.log(
    `  customFlags=${customFlags.length} sizes=${cfSizes.length} pricings=${cfPricings.length} configs=${cfConfigs.length} models=${cfModels.length}`,
  );
  console.log(
    `  readyToBuy=${readyToBuy.length} accessories=${accessories.length}`,
  );
  console.log(
    `  resources=${resources.length} resourceCategories=${resourceCategories.length}`,
  );

  console.log("→ upserting base tables…");

  const catMap = await upsertBy(
    supabase,
    "categories",
    categories.map((c) => ({
      webflow_id: c.id,
      name: str(c.fieldData.name) ?? "Untitled",
      slug: str(c.fieldData.slug) ?? c.id,
    })),
  );

  // Products first (without default_sku — we'll patch after SKUs land).
  const productMap = await upsertBy(
    supabase,
    "products",
    products.map((p) => ({
      webflow_id: p.id,
      name: str(p.fieldData.name) ?? "Untitled",
      slug: str(p.fieldData.slug) ?? p.id,
      description: str(p.fieldData.description),
      product_features_html: str(p.fieldData["product-feature"]),
      product_type: str(p.fieldData["ec-product-type"]),
      tax_category: str(p.fieldData["tax-category"]),
      requires_shipping: bool(p.fieldData.shippable, true),
      sku_properties: (p.fieldData["sku-properties"] as Database["public"]["Tables"]["products"]["Insert"]["sku_properties"]) ?? null,
    })),
  );

  const skuMap = await upsertBy(
    supabase,
    "skus",
    skus
      .map((s) => {
        const productWebflowId = refId(s.fieldData.product);
        const productId = productWebflowId ? productMap.get(productWebflowId) : null;
        if (!productId) return null;
        const price = (s.fieldData.price as WebflowPrice | undefined) ?? {};
        const compareAt = (s.fieldData["compare-at-price"] as WebflowPrice | undefined) ?? {};
        return {
          webflow_id: s.id,
          product_id: productId,
          name: str(s.fieldData.name) ?? "Untitled",
          slug: str(s.fieldData.slug) ?? s.id,
          sku_code: str(s.fieldData.sku),
          price_value: typeof price.value === "number" ? price.value / 100 : null,
          price_currency: price.unit ?? "EUR",
          compare_at_price_value:
            typeof compareAt.value === "number" ? compareAt.value / 100 : null,
          compare_at_price_currency: compareAt.unit ?? null,
          main_image_url: imageUrl(s.fieldData["main-image"]),
          more_image_urls: imageUrls(s.fieldData["more-images"]),
          sku_values: (s.fieldData["sku-values"] as Database["public"]["Tables"]["skus"]["Insert"]["sku_values"]) ?? null,
          width: num(s.fieldData.width),
          length: num(s.fieldData.length),
          height: num(s.fieldData.height),
          weight: num(s.fieldData.weight),
          // Canonical shipping-calc weight column. Editor authors a
          // Webflow integer field named "weight-grams". See
          // skills/unit_measurement.md.
          weight_grams: grams(s.fieldData["weight-grams"]),
          billing_method: str(s.fieldData["ec-sku-billing-method"]),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null),
  );

  // Patch products.default_sku_id now that SKUs exist.
  for (const p of products) {
    const defaultSkuWebflow = refId(p.fieldData["default-sku"]);
    const productId = productMap.get(p.id);
    if (!productId || !defaultSkuWebflow) continue;
    const skuId = skuMap.get(defaultSkuWebflow);
    if (!skuId) continue;
    const { error } = await supabase
      .from("products")
      .update({ default_sku_id: skuId })
      .eq("id", productId);
    if (error) throw new Error(`patch default_sku: ${error.message}`);
  }

  // Product ↔ Categories junction
  for (const p of products) {
    const productId = productMap.get(p.id);
    if (!productId) continue;
    const categoryIds = refIds(p.fieldData.category)
      .map((wid) => catMap.get(wid))
      .filter((id): id is string => Boolean(id));
    await replaceJunction(
      supabase,
      "product_categories",
      "product_id",
      "category_id",
      productId,
      categoryIds,
    );
  }

  await upsertBy(
    supabase,
    "ready_to_buy_items",
    readyToBuy.map((r) => ({
      webflow_id: r.id,
      name: str(r.fieldData.name) ?? "Untitled",
      slug: str(r.fieldData.slug) ?? r.id,
      product_external_id: str(r.fieldData["product-id"]),
      product_title: str(r.fieldData["product-title"]),
      product_price: str(r.fieldData["product-price"]),
      product_main_description_html: str(r.fieldData["product-main-description"]),
      product_main_image_url: imageUrl(r.fieldData["product-main-image"]),
      product_code_html: str(r.fieldData["product-code"]),
      meta_description: str(r.fieldData["meta-description"]),
    })),
  );

  const accMap = await upsertBy(
    supabase,
    "accessories",
    accessories.map((a) => ({
      webflow_id: a.id,
      name: str(a.fieldData.name) ?? "Untitled",
      slug: str(a.fieldData.slug) ?? a.id,
      image_url: imageUrl(a.fieldData["accesories-image"]),
      price: str(a.fieldData.price),
      discount: str(a.fieldData.discount),
      discounted_price: str(a.fieldData["discounted-price"]),
      details: str(a.fieldData.details),
      // Catalog SKU (e.g. ACC-BASE-BLK). Webflow field "sku".
      // Editor populates the 11 PDF codes; NULL until then.
      sku_code: str(a.fieldData.sku),
      // Shipping weight in integer grams. Webflow field "weight-grams".
      weight_grams: grams(a.fieldData["weight-grams"]),
    })),
  );

  const sizeMap = await upsertBy(
    supabase,
    "custom_flag_sizes",
    cfSizes.map((x) => ({
      webflow_id: x.id,
      name: str(x.fieldData.name) ?? "Untitled",
      slug: str(x.fieldData.slug) ?? x.id,
      mini_label: str(x.fieldData["mini-label"]),
      size_image_url: imageUrl(x.fieldData["size-image"]),
      // Shipping weight per size, integer grams. Webflow field
      // "weight-grams". For Beach Flag sizes the canonical values live
      // in src/lib/pricing-modules.ts (BEACH_FLAG_WEIGHTS_GRAMS); leave
      // the Webflow field empty there and the column stays NULL. Other
      // custom-flag categories should populate this in Webflow.
      weight_grams: grams(x.fieldData["weight-grams"]),
    })),
  );

  const pricingMap = await upsertBy(
    supabase,
    "custom_flag_quantity_pricings",
    cfPricings.map((x) => ({
      webflow_id: x.id,
      name: str(x.fieldData.name) ?? "Untitled",
      slug: str(x.fieldData.slug) ?? x.id,
      quantity: str(x.fieldData.quantity),
      price: str(x.fieldData.price),
      discount: str(x.fieldData.discount),
      tag_image_url: imageUrl(x.fieldData["tag-2"]),
    })),
  );

  const configMap = await upsertBy(
    supabase,
    "custom_flag_configurations",
    cfConfigs.map((x) => ({
      webflow_id: x.id,
      name: str(x.fieldData.name) ?? "Untitled",
      slug: str(x.fieldData.slug) ?? x.id,
      title: str(x.fieldData.title),
      description: str(x.fieldData.description),
      price: str(x.fieldData.price),
      image_url: imageUrl(x.fieldData.image),
    })),
  );

  const modelMap = await upsertBy(
    supabase,
    "custom_flag_models",
    cfModels.map((x) => ({
      webflow_id: x.id,
      name: str(x.fieldData.name) ?? "Untitled",
      slug: str(x.fieldData.slug) ?? x.id,
      title: str(x.fieldData.title),
      description: str(x.fieldData.description),
      image_url: imageUrl(x.fieldData.image),
    })),
  );

  const flagMap = await upsertBy(
    supabase,
    "custom_flags",
    customFlags.map((cf) => ({
      webflow_id: cf.id,
      name: str(cf.fieldData.name) ?? "Untitled",
      slug: str(cf.fieldData.slug) ?? cf.id,
      category: categoryEnum(cf.fieldData.category),
      banner_url: imageUrl(cf.fieldData.banner),
      is_featured: bool(cf.fieldData["is-featured"]),
      excerpt: str(cf.fieldData.excerpt),
      details_html: str(cf.fieldData.details),
      product_features_html: str(cf.fieldData["product-features"]),
      main_image_urls: imageUrls(cf.fieldData["main-images"]),
      more_image_urls: imageUrls(cf.fieldData["more-images"]),
    })),
  );

  // ---------------------------------------------------------------------
  // Resources
  // ---------------------------------------------------------------------
  const resourceCatMap = await upsertBy(
    supabase,
    "resource_categories",
    resourceCategories.map((c) => ({
      webflow_id: c.id,
      name: str(c.fieldData.name) ?? "Untitled",
      slug: str(c.fieldData.slug) ?? c.id,
      filter_value: str(c.fieldData["filter-value"]),
      initial_state: str(c.fieldData["initial-state"]),
    })),
  );

  await upsertBy(
    supabase,
    "resources",
    resources.map((r) => {
      const dateStr = str(r.fieldData.date);
      const categoryWebflowId = refId(r.fieldData.category);
      return {
        webflow_id: r.id,
        name: str(r.fieldData.name) ?? "Untitled",
        slug: str(r.fieldData.slug) ?? r.id,
        excerpt: str(r.fieldData.excerpt),
        contents_html: str(r.fieldData.contents),
        seo_description: str(r.fieldData["seo-description"]),
        thumbnail_url: imageUrl(r.fieldData.thumbnail),
        time_to_read: str(r.fieldData["time-to-read"]),
        published_at: dateStr,
        category_id: categoryWebflowId
          ? (resourceCatMap.get(categoryWebflowId) ?? null)
          : null,
      };
    }),
  );

  console.log("→ refreshing custom-flag option junctions…");
  for (const cf of customFlags) {
    const flagId = flagMap.get(cf.id);
    if (!flagId) continue;
    const sizeIds = refIds(cf.fieldData.sizes).map((w) => sizeMap.get(w)).filter(Boolean) as string[];
    const pricingIds = refIds(cf.fieldData["quantity-pricing-2"]).map((w) => pricingMap.get(w)).filter(Boolean) as string[];
    const configIds = refIds(cf.fieldData["configuration-2"]).map((w) => configMap.get(w)).filter(Boolean) as string[];
    const modelIds = refIds(cf.fieldData["models-2"]).map((w) => modelMap.get(w)).filter(Boolean) as string[];
    const accIds = refIds(cf.fieldData.test).map((w) => accMap.get(w)).filter(Boolean) as string[];

    await replaceJunction(supabase, "custom_flag_size_options", "custom_flag_id", "size_id", flagId, sizeIds);
    await replaceJunction(supabase, "custom_flag_pricing_options", "custom_flag_id", "pricing_id", flagId, pricingIds);
    await replaceJunction(supabase, "custom_flag_configuration_options", "custom_flag_id", "configuration_id", flagId, configIds);
    await replaceJunction(supabase, "custom_flag_model_options", "custom_flag_id", "model_id", flagId, modelIds);
    await replaceJunction(supabase, "custom_flag_accessory_options", "custom_flag_id", "accessory_id", flagId, accIds);
  }

  console.log("✓ sync complete");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
