-- Resources (blog/articles) and their categories.
-- Mirrors the Webflow CMS so the storefront can render the /resources index
-- and detail pages from Supabase.

create table resource_categories (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  filter_value text,
  initial_state text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table resources (
  id uuid primary key default gen_random_uuid(),
  webflow_id text unique,
  name text not null,
  slug text not null unique,
  excerpt text,
  contents_html text,
  seo_description text,
  thumbnail_url text,
  time_to_read text,
  published_at timestamptz,
  category_id uuid references resource_categories(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index resources_published_at_idx on resources(published_at desc);
create index resources_category_id_idx on resources(category_id);

create trigger resources_set_updated_at before update on resources
  for each row execute function set_updated_at();
create trigger resource_categories_set_updated_at before update on resource_categories
  for each row execute function set_updated_at();

alter table resources enable row level security;
alter table resource_categories enable row level security;

create policy resources_public_read on resources
  for select to anon, authenticated using (true);
create policy resource_categories_public_read on resource_categories
  for select to anon, authenticated using (true);
