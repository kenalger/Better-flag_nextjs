import { createSupabaseServerClient } from "./supabase/server";

export type ReadyToBuyProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: { value: number | null; currency: string };
  imageUrl: string | null;
};

export async function listReadyToBuyProducts(): Promise<ReadyToBuyProduct[]> {
  const supabase = createSupabaseServerClient();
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
    .select("id, name, slug, price_value, price_currency, main_image_url, more_image_urls")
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
  const supabase = createSupabaseServerClient();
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
          .select("id, name, slug, mini_label, size_image_url, created_at")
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
          .select("id, name, slug, image_url, price, discount, discounted_price, details, created_at")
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
