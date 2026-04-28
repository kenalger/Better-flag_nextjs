-- Better Flags shop schema
-- Mirrors Webflow CMS shop collections so the storefront can read from Supabase
-- instead of Webflow at runtime. Each table carries a `webflow_id` so the sync
-- script can upsert items idempotently.

create extension if not exists "pgcrypto";

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Catalog: categories, products, skus
-- ---------------------------------------------------------------------------

create table categories (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  description text,
  product_features_html text,
  product_type text,
  tax_category text,
  requires_shipping boolean not null default true,
  sku_properties jsonb,
  default_sku_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table product_categories (
  product_id uuid not null references products(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  primary key (product_id, category_id)
);

create table skus (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  product_id uuid not null references products(id) on delete cascade,
  name text not null,
  slug text not null,
  sku_code text,
  price_value numeric(12, 2),
  price_currency text default 'EUR',
  compare_at_price_value numeric(12, 2),
  compare_at_price_currency text,
  main_image_url text,
  more_image_urls text[] not null default '{}',
  sku_values jsonb,
  width numeric,
  length numeric,
  height numeric,
  weight numeric,
  billing_method text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, slug)
);

alter table products
  add constraint products_default_sku_fk
  foreign key (default_sku_id) references skus(id) on delete set null
  deferrable initially deferred;

create index skus_product_id_idx on skus(product_id);

-- ---------------------------------------------------------------------------
-- Ready-to-buy: simple stock items
-- ---------------------------------------------------------------------------

create table ready_to_buy_items (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  product_external_id text,
  product_title text,
  product_price text,
  product_main_description_html text,
  product_main_image_url text,
  product_code_html text,
  meta_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Accessories
-- ---------------------------------------------------------------------------

create table accessories (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  image_url text,
  price text,
  discount text,
  discounted_price text,
  details text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Custom flags + their option collections (sizes, pricing, configs, models)
-- ---------------------------------------------------------------------------

create type custom_flag_category as enum ('flags', 'banners', 'accessories');

create table custom_flag_sizes (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  mini_label text,
  size_image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table custom_flag_quantity_pricings (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  quantity text,
  price text,
  discount text,
  tag_image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table custom_flag_configurations (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  title text,
  description text,
  price text,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table custom_flag_models (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  title text,
  description text,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table custom_flags (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  category custom_flag_category,
  banner_url text,
  is_featured boolean not null default false,
  excerpt text,
  details_html text,
  product_features_html text,
  main_image_urls text[] not null default '{}',
  more_image_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table custom_flag_size_options (
  custom_flag_id uuid not null references custom_flags(id) on delete cascade,
  size_id uuid not null references custom_flag_sizes(id) on delete cascade,
  primary key (custom_flag_id, size_id)
);

create table custom_flag_pricing_options (
  custom_flag_id uuid not null references custom_flags(id) on delete cascade,
  pricing_id uuid not null references custom_flag_quantity_pricings(id) on delete cascade,
  primary key (custom_flag_id, pricing_id)
);

create table custom_flag_configuration_options (
  custom_flag_id uuid not null references custom_flags(id) on delete cascade,
  configuration_id uuid not null references custom_flag_configurations(id) on delete cascade,
  primary key (custom_flag_id, configuration_id)
);

create table custom_flag_model_options (
  custom_flag_id uuid not null references custom_flags(id) on delete cascade,
  model_id uuid not null references custom_flag_models(id) on delete cascade,
  primary key (custom_flag_id, model_id)
);

create table custom_flag_accessory_options (
  custom_flag_id uuid not null references custom_flags(id) on delete cascade,
  accessory_id uuid not null references accessories(id) on delete cascade,
  primary key (custom_flag_id, accessory_id)
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  for t in
    select unnest(array[
      'categories', 'products', 'skus', 'ready_to_buy_items', 'accessories',
      'custom_flags', 'custom_flag_sizes', 'custom_flag_quantity_pricings',
      'custom_flag_configurations', 'custom_flag_models'
    ])
  loop
    execute format(
      'create trigger %I_set_updated_at before update on %I
         for each row execute function set_updated_at()',
      t, t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security: storefront uses anon key with read-only access.
-- Writes happen from the sync script via the service role, which bypasses RLS.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  for t in
    select unnest(array[
      'categories', 'products', 'product_categories', 'skus',
      'ready_to_buy_items', 'accessories',
      'custom_flags', 'custom_flag_sizes', 'custom_flag_quantity_pricings',
      'custom_flag_configurations', 'custom_flag_models',
      'custom_flag_size_options', 'custom_flag_pricing_options',
      'custom_flag_configuration_options', 'custom_flag_model_options',
      'custom_flag_accessory_options'
    ])
  loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy %I on %I for select to anon, authenticated using (true)',
      t || '_public_read', t
    );
  end loop;
end;
$$;
