import {
  createSupabaseServerClient,
  SupabaseNotConfiguredError,
} from "./supabase/server";

function isNotConfigured(err: unknown): boolean {
  return err instanceof SupabaseNotConfiguredError;
}

export type ReadyToBuyProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: { value: number | null; currency: string };
  imageUrl: string | null;
};

export async function listReadyToBuyProducts(): Promise<ReadyToBuyProduct[]> {
  let supabase;
  try {
    supabase = createSupabaseServerClient();
  } catch (e) {
    if (isNotConfigured(e)) return [];
    throw e;
  }
  const { data: products, error } = await supabase
    .from("products")
    .select("id, name, slug, description, default_sku_id")
    .order("name", { ascending: true });
  if (error) throw new Error(`listReadyToBuyProducts: ${error.message}`);
  if (!products || products.length === 0) return [];

  const skuIds = products
    .map((p) => p.default_sku_id)
    .filter((id): id is string => Boolean(id));

  const skusById = new Map<
    string,
    { price_value: number | null; price_currency: string | null; main_image_url: string | null }
  >();
  if (skuIds.length > 0) {
    const { data: skus, error: skuErr } = await supabase
      .from("skus")
      .select("id, price_value, price_currency, main_image_url")
      .in("id", skuIds);
    if (skuErr) throw new Error(`listReadyToBuyProducts.skus: ${skuErr.message}`);
    for (const s of skus ?? []) skusById.set(s.id, s);
  }

  return products.map((p) => {
    const sku = p.default_sku_id ? skusById.get(p.default_sku_id) : undefined;
    return {
      id: p.id,
      name: p.name.trim(),
      slug: p.slug,
      description: p.description,
      price: {
        value: sku?.price_value ?? null,
        currency: sku?.price_currency ?? "EUR",
      },
      imageUrl: sku?.main_image_url ?? null,
    };
  });
}

/**
 * `details_html` from Webflow stores the section heading + description as:
 *   <p><strong>Capture Attention, Naturally.</strong></p>
 *   <p>Beach flags offer eye-level visibility...</p>
 * Split it into a heading and a body paragraph so the page can render them
 * with the correct typography classes instead of a generic rich-text dump.
 */
export function parseDetails(
  html: string | null,
): { heading: string | null; body: string | null } {
  if (!html) return { heading: null, body: null };
  const stripTags = (s: string) =>
    s
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/[‍\u200d]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const headingMatch = html.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
  const heading = headingMatch ? stripTags(headingMatch[1]) : null;
  // Body = HTML with the heading paragraph removed.
  const withoutHeadingPara = html.replace(
    /<p[^>]*>\s*<strong[^>]*>[\s\S]*?<\/strong>\s*<\/p>/i,
    "",
  );
  const body = stripTags(withoutHeadingPara) || null;
  return { heading, body };
}

/**
 * Webflow stores per-product feature lists as a single rich-text blob:
 *   <p><strong>Product Features:</strong></p>
 *   <ul>
 *     <li><strong>Material:</strong> Biodegradable polyester...</li>
 *     <li><strong>Printing:</strong> Sublimation...</li>
 *     ...
 *   </ul>
 * The visual design renders each <li> as a separate row with an icon.
 * This helper extracts the (label, body) pair per <li>.
 */
export function parseFeatureList(
  html: string | null,
): { label: string; body: string }[] {
  if (!html) return [];
  const stripTags = (s: string) =>
    s
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/[‍\u200d]/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const items: { label: string; body: string }[] = [];
  const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  for (const m of html.matchAll(liRegex)) {
    const inner = m[1];
    const strongMatch = inner.match(
      /<strong[^>]*>([\s\S]*?)<\/strong>([\s\S]*)/i,
    );
    let label = "";
    let body = "";
    if (strongMatch) {
      label = stripTags(strongMatch[1]).replace(/[:：]\s*$/, "");
      body = stripTags(strongMatch[2]);
    } else {
      body = stripTags(inner);
    }
    if (label || body) items.push({ label, body });
  }
  return items;
}

/**
 * SKU names from Webflow include the product name and option label
 * (e.g. "Dutch Flag - Better Flags® Sizes: 20 x 30 cm"). On the variant
 * picker we only want the option value ("20 x 30 cm").
 */
export function shortSkuLabel(skuName: string, productName: string): string {
  let label = skuName.trim();
  if (label.startsWith(productName)) {
    label = label.slice(productName.length).trim();
  }
  const colonIdx = label.lastIndexOf(": ");
  if (colonIdx >= 0) {
    label = label.slice(colonIdx + 2).trim();
  }
  return label || skuName;
}

export function formatPrice(value: number | null, currency: string): string {
  if (value === null) return "";
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

// ---------------------------------------------------------------------------
// Product detail — ready-to-buy
// ---------------------------------------------------------------------------

export type ProductSku = {
  id: string;
  name: string;
  slug: string;
  /** Catalog SKU code (e.g. "BF-001-RED-M"). Whatever the Webflow editor
   *  typed into the `sku` field. Null on legacy rows that predate
   *  populated SKUs. */
  skuCode: string | null;
  /** Shipping weight per piece, integer grams. Null until populated in
   *  Webflow. See skills/unit_measurement.md. */
  weightGrams: number | null;
  priceValue: number | null;
  priceCurrency: string;
  mainImageUrl: string | null;
  moreImageUrls: string[];
};

export type ProductDetail = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  productFeaturesHtml: string | null;
  defaultSkuId: string | null;
  skus: ProductSku[];
};

export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
  const supabase = createSupabaseServerClient();
  const { data: product, error } = await supabase
    .from("products")
    .select("id, name, slug, description, product_features_html, default_sku_id")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(`getProductBySlug: ${error.message}`);
  if (!product) return null;

  const { data: skus, error: skuErr } = await supabase
    .from("skus")
    .select(
      "id, name, slug, sku_code, weight_grams, price_value, price_currency, main_image_url, more_image_urls",
    )
    .eq("product_id", product.id)
    .order("price_value", { ascending: true });
  if (skuErr) throw new Error(`getProductBySlug.skus: ${skuErr.message}`);

  return {
    id: product.id,
    name: product.name.trim(),
    slug: product.slug,
    description: product.description,
    productFeaturesHtml: product.product_features_html,
    defaultSkuId: product.default_sku_id,
    skus: (skus ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      skuCode: s.sku_code,
      weightGrams: s.weight_grams,
      priceValue: s.price_value,
      priceCurrency: s.price_currency ?? "EUR",
      mainImageUrl: s.main_image_url,
      moreImageUrls: s.more_image_urls ?? [],
    })),
  };
}

export async function listProductSlugs(): Promise<string[]> {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase.from("products").select("slug");
  if (error) throw new Error(`listProductSlugs: ${error.message}`);
  return (data ?? []).map((r) => r.slug);
}

// ---------------------------------------------------------------------------
// Custom flags listing + detail
// ---------------------------------------------------------------------------

export type CustomFlagListItem = {
  id: string;
  name: string;
  slug: string;
  excerpt: string | null;
  bannerUrl: string | null;
  isFeatured: boolean;
};

export async function listCustomFlags(): Promise<CustomFlagListItem[]> {
  let supabase;
  try {
    supabase = createSupabaseServerClient();
  } catch (e) {
    if (isNotConfigured(e)) return [];
    throw e;
  }
  const { data, error } = await supabase
    .from("custom_flags")
    .select("id, name, slug, excerpt, banner_url, is_featured")
    .order("is_featured", { ascending: false })
    .order("name", { ascending: true });

  if (error) throw new Error(`listCustomFlags: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    excerpt: r.excerpt,
    bannerUrl: r.banner_url,
    isFeatured: r.is_featured,
  }));
}

export type CustomFlagSize = {
  id: string;
  name: string;
  slug: string;
  miniLabel: string | null;
  imageUrl: string | null;
  /** Shipping weight per piece, integer grams. Null until populated in
   *  Webflow. For Beach Flag sizes the canonical values come from
   *  BEACH_FLAG_WEIGHTS_GRAMS in pricing-modules.ts, not from this column.
   *  See skills/unit_measurement.md. */
  weightGrams: number | null;
};

export type CustomFlagPricing = {
  id: string;
  name: string;
  slug: string;
  quantity: string | null;
  price: string | null;
  discount: string | null;
  tagImageUrl: string | null;
};

export type CustomFlagConfiguration = {
  id: string;
  name: string;
  slug: string;
  title: string | null;
  description: string | null;
  price: string | null;
  imageUrl: string | null;
};

export type CustomFlagModel = {
  id: string;
  name: string;
  slug: string;
  title: string | null;
  description: string | null;
  imageUrl: string | null;
};

export type CustomFlagAccessory = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  price: string | null;
  discount: string | null;
  discountedPrice: string | null;
  details: string | null;
  /** Catalog SKU (e.g. "ACC-BASE-BLK"). Null until populated in Webflow.
   *  See skills/skuSetup.md. */
  skuCode: string | null;
  /** Shipping weight per piece, integer grams. Null until populated in
   *  Webflow. See skills/unit_measurement.md. */
  weightGrams: number | null;
};

export type CustomFlagDetail = {
  id: string;
  name: string;
  slug: string;
  excerpt: string | null;
  bannerUrl: string | null;
  detailsHtml: string | null;
  productFeaturesHtml: string | null;
  mainImageUrls: string[];
  moreImageUrls: string[];
  category: "flags" | "banners" | "accessories" | null;
  sizes: CustomFlagSize[];
  pricings: CustomFlagPricing[];
  configurations: CustomFlagConfiguration[];
  models: CustomFlagModel[];
  accessories: CustomFlagAccessory[];
};

export async function getCustomFlagBySlug(
  slug: string,
): Promise<CustomFlagDetail | null> {
  const supabase = createSupabaseServerClient();
  const { data: flag, error } = await supabase
    .from("custom_flags")
    .select(
      "id, name, slug, excerpt, banner_url, details_html, product_features_html, main_image_urls, more_image_urls, category",
    )
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(`getCustomFlagBySlug: ${error.message}`);
  if (!flag) return null;

  const [sizeRefs, pricingRefs, configRefs, modelRefs, accRefs] = await Promise.all([
    supabase.from("custom_flag_size_options").select("size_id").eq("custom_flag_id", flag.id),
    supabase.from("custom_flag_pricing_options").select("pricing_id").eq("custom_flag_id", flag.id),
    supabase.from("custom_flag_configuration_options").select("configuration_id").eq("custom_flag_id", flag.id),
    supabase.from("custom_flag_model_options").select("model_id").eq("custom_flag_id", flag.id),
    supabase.from("custom_flag_accessory_options").select("accessory_id").eq("custom_flag_id", flag.id),
  ]);
  for (const r of [sizeRefs, pricingRefs, configRefs, modelRefs, accRefs]) {
    if (r.error) throw new Error(`getCustomFlagBySlug.refs: ${r.error.message}`);
  }

  const sizeIds = (sizeRefs.data ?? []).map((r) => r.size_id);
  const pricingIds = (pricingRefs.data ?? []).map((r) => r.pricing_id);
  const configIds = (configRefs.data ?? []).map((r) => r.configuration_id);
  const modelIds = (modelRefs.data ?? []).map((r) => r.model_id);
  const accIds = (accRefs.data ?? []).map((r) => r.accessory_id);

  const [sizesRes, pricingsRes, configsRes, modelsRes, accsRes] = await Promise.all([
    sizeIds.length
      ? supabase
          .from("custom_flag_sizes")
          .select(
            "id, name, slug, mini_label, size_image_url, weight_grams, created_at",
          )
          .in("id", sizeIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    pricingIds.length
      ? supabase
          .from("custom_flag_quantity_pricings")
          .select("id, name, slug, quantity, price, discount, tag_image_url, created_at")
          .in("id", pricingIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    configIds.length
      ? supabase
          .from("custom_flag_configurations")
          .select("id, name, slug, title, description, price, image_url, created_at")
          .in("id", configIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    modelIds.length
      ? supabase
          .from("custom_flag_models")
          .select("id, name, slug, title, description, image_url, created_at")
          .in("id", modelIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    accIds.length
      ? supabase
          .from("accessories")
          .select(
            "id, name, slug, image_url, price, discount, discounted_price, details, sku_code, weight_grams, created_at",
          )
          .in("id", accIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const r of [sizesRes, pricingsRes, configsRes, modelsRes, accsRes]) {
    if (r.error) throw new Error(`getCustomFlagBySlug.options: ${r.error.message}`);
  }

  // Webflow stores these in a deliberate order, but the bulk upsert lands them
  // with identical created_at timestamps so DB ordering is arbitrary. Sort by
  // the natural numeric key embedded in the row's text fields instead.
  const sizeRank = (label: string | null, name: string): number => {
    const fromLabel = label ? parseFloat(label.replace(",", ".")) : NaN;
    if (!Number.isNaN(fromLabel)) return fromLabel;
    const order = ["XS", "S", "M", "L", "XL", "XXL"].indexOf(name.toUpperCase());
    return order >= 0 ? order : 0;
  };
  const quantityRank = (q: string | null, name: string): number => {
    const source = q ?? name ?? "";
    const match = source.match(/(\d+)/);
    return match ? parseInt(match[1], 10) : 0;
  };
  const priceRank = (price: string | null): number => {
    if (!price) return 0;
    const match = price.match(/(\d+(?:[.,]\d+)?)/);
    return match ? parseFloat(match[1].replace(",", ".")) : 0;
  };

  return {
    id: flag.id,
    name: flag.name,
    slug: flag.slug,
    excerpt: flag.excerpt,
    bannerUrl: flag.banner_url,
    detailsHtml: flag.details_html,
    productFeaturesHtml: flag.product_features_html,
    mainImageUrls: flag.main_image_urls ?? [],
    moreImageUrls: flag.more_image_urls ?? [],
    category: flag.category,
    sizes: (sizesRes.data ?? [])
      .map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        miniLabel: s.mini_label,
        imageUrl: s.size_image_url,
        weightGrams: s.weight_grams,
      }))
      .sort((a, b) => sizeRank(a.miniLabel, a.name) - sizeRank(b.miniLabel, b.name)),
    pricings: (pricingsRes.data ?? [])
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        quantity: p.quantity,
        price: p.price,
        discount: p.discount,
        tagImageUrl: p.tag_image_url,
      }))
      .sort((a, b) => quantityRank(a.quantity, a.name) - quantityRank(b.quantity, b.name)),
    configurations: (configsRes.data ?? [])
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        title: c.title,
        description: c.description,
        price: c.price,
        imageUrl: c.image_url,
      }))
      .sort((a, b) => priceRank(a.price) - priceRank(b.price)),
    models: (modelsRes.data ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      slug: m.slug,
      title: m.title,
      description: m.description,
      imageUrl: m.image_url,
    })),
    accessories: (accsRes.data ?? [])
      .map((a) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        imageUrl: a.image_url,
        price: a.price,
        discount: a.discount,
        discountedPrice: a.discounted_price,
        details: a.details,
        skuCode: a.sku_code,
        weightGrams: a.weight_grams,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function listCustomFlagSlugs(): Promise<string[]> {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase.from("custom_flags").select("slug");
  if (error) throw new Error(`listCustomFlagSlugs: ${error.message}`);
  return (data ?? []).map((r) => r.slug);
}

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

export type ResourceListItem = {
  id: string;
  name: string;
  slug: string;
  excerpt: string | null;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  timeToRead: string | null;
  categoryName: string | null;
};

export async function listResources(): Promise<ResourceListItem[]> {
  const supabase = createSupabaseServerClient();
  const [resRes, catRes] = await Promise.all([
    supabase
      .from("resources")
      .select(
        "id, name, slug, excerpt, thumbnail_url, published_at, time_to_read, category_id, sort_priority",
      )
      // Pinned rows first (higher sort_priority ranks higher; NULL = unpinned),
      // then newest by published_at.
      .order("sort_priority", { ascending: false, nullsFirst: false })
      .order("published_at", { ascending: false, nullsFirst: false }),
    supabase.from("resource_categories").select("id, name, filter_value"),
  ]);
  if (resRes.error) throw new Error(`listResources: ${resRes.error.message}`);
  if (catRes.error)
    throw new Error(`listResources.categories: ${catRes.error.message}`);

  // Webflow stores generic names ("Category 1") on the row and the
  // human-readable label on `filter_value` ("Why CiCLO", "Press").
  const catLabel = new Map<string, string>();
  for (const c of catRes.data ?? []) {
    catLabel.set(c.id, c.filter_value?.trim() || c.name);
  }

  return (resRes.data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    excerpt: r.excerpt,
    thumbnailUrl: r.thumbnail_url,
    publishedAt: r.published_at,
    timeToRead: r.time_to_read,
    categoryName: r.category_id ? (catLabel.get(r.category_id) ?? null) : null,
  }));
}

const MONTH_ABBREV = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatResourceDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = MONTH_ABBREV[d.getUTCMonth()];
  const year = String(d.getUTCFullYear()).slice(-2);
  return `${day} ${month} ${year}`;
}

export function formatResourceDateLong(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = MONTH_ABBREV[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

export async function getResourceBySlug(
  slug: string,
): Promise<(ResourceListItem & { contentsHtml: string | null }) | null> {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase
    .from("resources")
    .select(
      "id, name, slug, excerpt, thumbnail_url, published_at, time_to_read, contents_html, category_id",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`getResourceBySlug: ${error.message}`);
  if (!data) return null;

  let categoryName: string | null = null;
  if (data.category_id) {
    const { data: cat } = await supabase
      .from("resource_categories")
      .select("name, filter_value")
      .eq("id", data.category_id)
      .maybeSingle();
    categoryName = cat?.filter_value?.trim() || cat?.name || null;
  }

  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    excerpt: data.excerpt,
    thumbnailUrl: data.thumbnail_url,
    publishedAt: data.published_at,
    timeToRead: data.time_to_read,
    categoryName,
    contentsHtml: data.contents_html,
  };
}

export async function listResourceSlugs(): Promise<string[]> {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase.from("resources").select("slug");
  if (error) throw new Error(`listResourceSlugs: ${error.message}`);
  return (data ?? []).map((r) => r.slug);
}
