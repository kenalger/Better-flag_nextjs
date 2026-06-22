# Better Flags

Storefront for biodegradable polyester flags (CiCLO®-enhanced), built on Next.js 16 (App Router) with a Webflow-exported visual layer, Supabase as the catalog + order store, Stripe for payments, and Intervlag for custom-flag print fulfillment.

For a deep dive into flows, conventions, and known gaps, see [`handoff.md`](./handoff.md).

---

## Tech stack

| Concern             | Tool                                                 |
| ------------------- | ---------------------------------------------------- |
| Framework           | Next.js 16.2.3 (App Router) on React 19.2            |
| Styling             | Webflow-exported CSS + Tailwind v4 (PostCSS)         |
| Database            | Supabase (Postgres + Storage)                        |
| Payments            | Stripe (`apiVersion: "2026-04-22.dahlia"`)           |
| CMS source          | Webflow Data API (sync-only)                         |
| Print fulfillment   | Intervlag (XML)                                      |
| Cart                | Client-only, `localStorage["bf-cart-v1"]`            |
| Language            | TypeScript                                           |

## Scripts

```bash
npm run dev              # Next dev server
npm run build            # Production build
npm run start            # Production server
npm run lint             # ESLint
npm run sync             # Pull Webflow collections into Supabase
npm run supabase:types   # Regenerate src/lib/supabase/types.ts
```

## Environment

Required `.env.local` keys:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — required for any write path (checkout insert, webhook update, design upload, sync script)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `NEXT_PUBLIC_SITE_URL` — used to build Stripe success/cancel URLs
- `WEBFLOW_API_TOKEN`, `WEBFLOW_SITE_ID` — sync script only

---

## Architecture at a glance

```
Webflow CMS                Supabase                  Next.js App                 Stripe              Intervlag
-----------                --------                  -----------                 ------              ---------
catalog rows  --sync-->    catalog tables  --read--> server components
                                            (ISR)                                                    
                                                     /ready-to-buy, /product/[slug]
                                                     /custom-flags, /custom-flags/[slug]
                                                     -> client cart (localStorage)
                                                     -> /checkout -> /api/checkout
                                                                          |
                                                     stripe_orders <--insert
                                                                          |
                                                                       create session --> Stripe Checkout (hosted)
                                                                                                      |
                                                                                                   webhook
                                                                                                      |
                                                     stripe_orders <--update (paid)
                                                     intervlag_orders <--insert (per custom line)
                                                                                                      |
                                                                                                   XML POST --> Intervlag
```

Two product types share one cart and one Stripe Checkout session:

- **Ready-to-Buy (RTB)** — `products` + `skus`. Fixed price, standard add-to-cart.
- **Custom Flags** — `custom_flags` + option catalogs. Configurator → quote → cart → Stripe → webhook fans out one Intervlag XML order per custom line.

---

## Data model

The schema lives in the `public` schema of the Supabase project. Generated types: [`src/lib/supabase/types.ts`](./src/lib/supabase/types.ts).

> **Note on foreign keys.** The catalog tables carry related-row UUIDs in columns like `skus.product_id`, `resources.category_id`, and the `custom_flag_*_options` join tables, **but no foreign-key constraints are declared at the database level** (every table's `Relationships: []` in the generated types is empty). Relationships are enforced by the sync script and application code, not by Postgres. Treat the diagram below as a logical map; orphaned rows are technically possible if the sync misbehaves.

### Logical ER diagram

```mermaid
erDiagram
    categories ||--o{ product_categories : "category_id"
    products ||--o{ product_categories : "product_id"
    products ||--o{ skus : "product_id"
    products }o--|| skus : "default_sku_id"

    custom_flags ||--o{ custom_flag_size_options : "custom_flag_id"
    custom_flags ||--o{ custom_flag_pricing_options : "custom_flag_id"
    custom_flags ||--o{ custom_flag_configuration_options : "custom_flag_id"
    custom_flags ||--o{ custom_flag_model_options : "custom_flag_id"
    custom_flags ||--o{ custom_flag_accessory_options : "custom_flag_id"

    custom_flag_sizes ||--o{ custom_flag_size_options : "size_id"
    custom_flag_quantity_pricings ||--o{ custom_flag_pricing_options : "pricing_id"
    custom_flag_configurations ||--o{ custom_flag_configuration_options : "configuration_id"
    custom_flag_models ||--o{ custom_flag_model_options : "model_id"
    accessories ||--o{ custom_flag_accessory_options : "accessory_id"

    resource_categories ||--o{ resources : "category_id"

    stripe_orders ||..o{ intervlag_orders : "reference prefix (BF-...-N)"
```

Notation: solid line = relationship modelled by a column on one side; dashed line = correlation via a string convention (no shared id column).

### Tables

#### Catalog — Ready-to-Buy

| Table                | Purpose                                                                    | Key relationships                                |
| -------------------- | -------------------------------------------------------------------------- | ------------------------------------------------ |
| `products`           | RTB product. `default_sku_id`, `product_features_html`, `description`.     | `default_sku_id` → `skus.id`                     |
| `skus`               | Variant of a product. `price_value`, `price_currency`, `main_image_url`, `sku_code` (catalog SKU), `weight_grams` (shipping weight). Legacy `weight` numeric column kept until follow-up cleanup. | `product_id` → `products.id`                     |
| `categories`         | Shared category taxonomy.                                                  | —                                                |
| `product_categories` | Join table (composite PK `product_id, category_id`).                       | `product_id` → `products.id`, `category_id` → `categories.id` |
| `ready_to_buy_items` | Legacy mirror of the Webflow RTB collection. **Not read** by current pages. | Standalone.                                     |

#### Catalog — Custom Flags

| Table                                | Purpose                                                                       |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `custom_flags`                       | Top-level flag definition. `category` enum (`flags`/`banners`/`accessories`), `banner_url`, `details_html`, `main_image_urls[]`, `more_image_urls[]`, `is_featured`. |
| `custom_flag_sizes`                  | Available sizes (`name`, `mini_label`, `size_image_url`, `weight_grams`). For Beach Flag sizes the canonical weight lives in `pricing-modules.ts#BEACH_FLAG_WEIGHTS_GRAMS` (column stays NULL).  |
| `custom_flag_quantity_pricings`      | Quantity tier cards (`quantity`, `price`, `discount`, `tag_image_url`) — Webflow stores prices as **strings**. |
| `custom_flag_configurations`         | Configuration option cards (`title`, `description`, `price`, `image_url`).    |
| `custom_flag_models`                 | Model option cards (`title`, `description`, `image_url`).                     |
| `accessories`                        | Shared accessory catalog (`price`, `discount`, `discounted_price`, `details`, `image_url`, `sku_code` catalog SKU, `weight_grams` shipping weight). |

Each custom flag declares which option subsets it offers via the join tables below — every join is a thin two-column table with a composite PK.

| Join table                              | Composite PK                                |
| --------------------------------------- | ------------------------------------------- |
| `custom_flag_size_options`              | `(custom_flag_id, size_id)`                 |
| `custom_flag_pricing_options`           | `(custom_flag_id, pricing_id)`              |
| `custom_flag_configuration_options`     | `(custom_flag_id, configuration_id)`        |
| `custom_flag_model_options`             | `(custom_flag_id, model_id)`                |
| `custom_flag_accessory_options`         | `(custom_flag_id, accessory_id)`            |

#### Resources (blog)

| Table                 | Purpose                                                                |
| --------------------- | ---------------------------------------------------------------------- |
| `resources`           | Article (`name`, `excerpt`, `contents_html`, `thumbnail_url`, `published_at`, `time_to_read`, `seo_description`). |
| `resource_categories` | Category (`name`, `filter_value`, `initial_state`).                    |

Relationship: `resources.category_id` → `resource_categories.id` (nullable).

#### Orders (owned by this app, not synced)

| Table              | Purpose                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `stripe_orders`    | One row per Stripe Checkout session. `reference` (e.g. `BF-LZ12-AB3CDE`), `status` (`pending`/`paid`/`expired`/`failed`), `amount_total_cents`, `currency`, `items` (JSON snapshot), `stripe_session_id`, `stripe_payment_intent_id`, `customer_email`, `customer_name`. |
| `intervlag_orders` | One row **per custom flag line** of a paid order. `reference` = `<stripe-order-ref>-<line-index>`, `flag_slug`, `flag_name`, `customer_*`, `delivery_choice`, `selections` (JSON), `totals` (JSON), `xml_content`, `status` (defaults `paid`, or `pending` for legacy `/api/quote`). |

Correlation between the two is by **string prefix on `reference`**, not by a FK. Looking up the Intervlag dispatches for a Stripe order means querying `intervlag_orders.reference LIKE '<stripe-ref>-%'`.

### Webflow sync key

Every Webflow-sourced row carries a stable `webflow_id` column used as the upsert key by [`scripts/sync-webflow.ts`](./scripts/sync-webflow.ts). Re-running `npm run sync` is idempotent.

### Storage

- Bucket `design-uploads` (public, 80 MB cap, created on demand).
- Path schema:
  - Cart upload: `cart-<base36-ts>-<rand>/<safeName>`
  - Quote upload: `<order-reference>/<safeName>`

### Enums

| Enum                  | Values                                  |
| --------------------- | --------------------------------------- |
| `custom_flag_category` | `flags`, `banners`, `accessories`      |

---

## Where to look first

| Symptom                                  | Start here                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| Empty product/custom flag lists          | `isSupabaseConfigured()` warning in server logs                         |
| "Stripe didn't return a checkout URL"    | `src/app/api/checkout/route.ts` + `STRIPE_SECRET_KEY`                   |
| Webhook signature errors                 | `STRIPE_WEBHOOK_SECRET` mismatch or wrong endpoint                      |
| Order stuck "pending" after payment      | Webhook delivery (Stripe dashboard) + success-page backstop in `src/app/order/success/page.tsx` |
| Wrong total on Stripe checkout for custom | `unitPrice` math in `QuoteWidget.handleAddToCart`                       |
| Intervlag XML missing fields             | `buildIntervlagXml` + Stripe address shape in webhook                   |
| Stale catalog                            | Re-run `npm run sync`                                                   |

See [`handoff.md`](./handoff.md) for the full architectural walkthrough, cart logic, configurator details, and known gaps.
