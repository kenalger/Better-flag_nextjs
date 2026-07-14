# Better Flags — Handoff Document

A working snapshot of the Better Flags storefront: what it is, what's in the
codebase today, how the major flows hang together, and where the seams are
between the moving parts (Next.js, Webflow assets, Supabase, Stripe,
Intervlag).

---

## 1. What this app is

Better Flags is a marketing + commerce site for biodegradable polyester flags
(enhanced with CiCLO®). It sells two distinct product types:

- **Ready-to-Buy (RTB)** — pre-made flag SKUs with fixed prices. Standard
  add-to-cart → Stripe checkout.
- **Custom Flags** — large configurable orders (model, size, quantity tier,
  configuration, accessories, delivery speed, optional design service / file
  upload). After payment, these are dispatched to **Intervlag** (Probo's
  print partner) via an XML order spec.

Both line types live in the same cart and check out through a single Stripe
Checkout session.

The visual design was originally built in Webflow. The repo serves Webflow's
exported CSS (`public/css/*`), JS interactions (`public/js/webflow.js`) and
images as static assets, while all dynamic content is pulled from Supabase
via Next.js server components.

---

## 2. Tech stack

| Concern              | Tool                                                |
| -------------------- | --------------------------------------------------- |
| Framework            | Next.js 16.2.3 (App Router) on React 19.2           |
| Styling              | Webflow-exported CSS + Tailwind v4 (PostCSS)        |
| Database             | Supabase (Postgres + Storage)                       |
| Payments             | Stripe (`@stripe/stripe-js` + `stripe` v22, pinned `apiVersion: "2026-04-22.dahlia"`) |
| CMS source           | Webflow Data API (sync-only, not read at runtime)   |
| Print fulfillment    | Intervlag (XML over their order spec)               |
| Cart                 | Client-only, `localStorage` (key `bf-cart-v1`)      |
| Lang                 | TypeScript                                          |

### Scripts (`package.json`)

- `npm run dev` — Next dev server
- `npm run build` / `npm run start`
- `npm run lint`
- `npm run sync` — runs `scripts/sync-webflow.ts` to pull every Webflow
  collection into Supabase
- `npm run supabase:types` — regenerates `src/lib/supabase/types.ts` against
  the live Supabase project (`psjhorqfducctgsfhmbg`)
- One-off maintenance script (run manually with `npx tsx`, not in
  `package.json`): `scripts/convert-fonts.ts` (TTF→woff2 for the self-hosted
  Spacegrotesk faces) and `scripts/optimize-images.ts` (sharp, near-lossless
  in-place recompression of `public/images` — 24 MB → 11 MB; see the §10
  2026-07-09 images note).

### Running migrations

Migrations live in `supabase/migrations/` (numbered SQL files). Apply via
**Supabase Studio in the browser** — no CLI install required:

1. Open https://supabase.com/dashboard and pick the **Better Flags** project
   (`psjhorqfducctgsfhmbg`).
2. Left sidebar → **SQL Editor** → **+ New query**.
3. Paste the contents of the next unapplied migration file (in numeric order;
   the latest is `0004_intervlag_reference_unique.sql`). **⚠️ `0004` MUST be
   applied before deploying the async-payments webhook change** — the webhook
   now upserts `intervlag_orders` with `onConflict: "reference"`, which needs
   the unique index `0004` creates, or every custom dispatch throws.
4. Click **Run** (or **Ctrl+Enter**). `ALTER TABLE` returns "Success. No
   rows returned" — that's the expected output.
5. After applying schema changes, regenerate the local types so the app
   stays in sync: `npm run supabase:types`.

Migrations are NOT auto-applied by the sync script or the app. They are a
manual, deliberate step. Failure mode if you forget: queries that reference
new columns return `column does not exist` errors at runtime.

The Supabase CLI (`supabase db push`) does the same thing but requires a
local install (Scoop on Windows: `scoop bucket add supabase ...; scoop
install supabase`). Studio is the documented path; CLI is only worth setting
up if you're authoring migrations regularly.

### Environment variables (`.env.local`)

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — required for any write path (checkout
  insert, webhook update, design upload, sync script)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` — **no longer required (2026-07-02)**:
  checkout reverted to the Stripe-hosted Checkout Session redirect, which
  runs entirely off `STRIPE_SECRET_KEY`. Only needed again if the embedded
  Payment Element (`src/app/checkout/StripePaymentBox.tsx`, currently
  unmounted) is ever re-enabled; it would have to match the account/mode of
  `STRIPE_SECRET_KEY`, and `NEXT_PUBLIC_*` is baked in at server start
  (restart `npm run dev` after adding).
- `NEXT_PUBLIC_SITE_URL` — used to build Stripe success/cancel URLs
- `WEBFLOW_API_TOKEN`, `WEBFLOW_SITE_ID` — sync script only
- `PRODUCTION_EMAIL` — **optional** catch-all fallback for the production Job
  Order email. **No longer has a hardcoded default** (the old
  `okapokafernado@gmail.com` catch-all was removed 2026-07-08). If neither a
  route address nor `PRODUCTION_EMAIL` is set, the Job Order send is **skipped
  and logged** — never sent to a stale personal inbox.
- **Route-driven production recipients (2026-07-08)** — the Job Order email TO
  address is resolved per fulfillment route (see §10 #14). Each route address is
  **required for that route to email** — set them before going live, or paid R4
  orders won't reach Intervlag, etc.:
  - `HEMPTEX_NL_EMAIL` — R1 Hemptex NL partner (PDF Job Order)
  - `INTERVLAG_ORDER_EMAIL` — R4 CiCLO NL Express / Intervlag (Job Order PDF +
    attached order XML file)
  - `CICLO_CN_EMAIL` — R5 CiCLO China partner (PDF Job Order)
  Each falls back to `PRODUCTION_EMAIL` if its own key is unset; if BOTH are
  unset the send is skipped (logged). These live in `.env.local` (local) /
  `.env` (deploy). Restart the dev server after adding (env is read at
  startup). R2 (Hemptex India) and R3 (Fahnen Gaertner) are NOT wired.

Missing Supabase env → list endpoints return empty arrays via
`SupabaseNotConfiguredError`; missing `STRIPE_SECRET_KEY` → first checkout
throws a clear error from `getStripe()`. (The
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` "Online payment isn't configured yet"
fallback only applies to the unmounted embedded Payment Element — the live
hosted-Checkout flow never touches it.)

#### `.env` (live/prod) vs `.env.local` (local test) — precedence trap

Both files exist on this machine and are **both gitignored** (neither is
committed — deployment supplies env another way). They hold **different Stripe
modes**, so which one wins matters:

| Key | `.env` (deploy/prod) | `.env.local` (local dev) |
| --- | -------------------- | ------------------------ |
| `STRIPE_SECRET_KEY` | `rk_live_…` — **LIVE, real charges** | `sk_test_…` — test mode |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` dashboard endpoint | `whsec_…` local `stripe listen` |
| `NEXT_PUBLIC_SITE_URL` | `https://betterflags.com` | `http://localhost:3000` |
| `SENDGRID_API_KEY`, `PRODUCTION_EMAIL`, `QUOTE_NOTIFICATION_EMAIL`, `ADMIN_API_TOKEN` | *(absent)* | present |

**⚠️ Next.js loads `.env.local` in every environment except `test`, and it
OVERRIDES `.env` — including in production.** So the live `.env` values only
take effect if **`.env.local` is NOT present in the deployed build**:

- Platform dashboard deploy (Vercel/Netlify — env vars pasted in the UI): fine,
  no `.env.local` ships.
- File-copy to a server: **do NOT copy `.env.local`**, or its test key silently
  wins over the live key in `.env`.

Owner intent (confirmed 2026-07-03): **test locally, live on deploy** — so the
current arrangement is deliberate. Do NOT delete `.env.local` or merge the live
key into it to "make local go live" without an explicit request (the handoff
history has a standing decision to stay in test mode locally — real charges,
`4242` stops working, and a local `stripe listen` never receives live events).
The email/admin keys live ONLY in `.env.local`, so if `.env` is ever used as the
sole source on a host, those must be added there too.

---

## 3. Routing map

### Pages (`src/app/**/page.tsx`)

| Route                       | Server/Client | Purpose                                                          |
| --------------------------- | ------------- | ---------------------------------------------------------------- |
| `/`                         | Server, ISR 300s | Marketing landing page (hero, featured RTB, custom-flag hover list, FAQ) |
| `/about`                    | Server        | About / brand story                                              |
| `/sustainability`           | Server        | Sustainability story + `VsTabs` client island                    |
| `/ready-to-buy`             | Server, ISR 300s | RTB collection grid                                              |
| `/product/[slug]`           | Server        | RTB detail page; embeds `ProductBuyForm` (client) for add-to-cart |
| `/custom-flags`             | Server, ISR 300s | Custom-flag collection grid                                      |
| `/custom-flags/[slug]`      | Server        | Configurator page; embeds `Configurator` + `QuoteWidget` clients |
| `/resources`                | Server        | Resource index (blog-style)                                      |
| `/resources/[slug]`         | Server        | Single resource article                                          |
| `/contact-us`               | Server        | Contact info                                                     |
| `/shipping-returns`         | Server        | Shipping & returns policy                                        |
| `/privacy-policy`           | Server        | Privacy policy                                                   |
| `/cookies-settings`         | Server        | Cookies                                                          |
| `/checkout`                 | Client        | Dedicated review/place-order page — handles both RTB + custom in one Stripe session |
| `/order/success`            | Server, dynamic | Stripe success return — confirms payment + clears cart; shows a "Payment processing" state for async methods returning `unpaid` |
| `/order/cancelled`          | Server        | Stripe cancel return                                             |
| `/order/awaiting-quote`     | Server, dynamic | Cart Interceptor confirmation — shows the reference, clears cart |
| `/quote/[ref]`              | Server, dynamic | Customer-facing quotation page (pending / quoted Pay-Now / paid) — **vestigial**, the live quote flow is offline and never links here |

**Checkout architecture:** the cart drawer in `src/components/Cart.tsx`
navigates to `/checkout`. The `/checkout` page owns submission to
`/api/checkout`, which still returns a Stripe-hosted Checkout Session URL.
There is no on-site payment form — Stripe handles the card capture.

### API routes (`src/app/api/**/route.ts`)

| Route                       | Method | Purpose                                                   |
| --------------------------- | ------ | --------------------------------------------------------- |
| `/api/checkout`             | POST   | Validates cart, computes VAT, snapshots items into `stripe_orders`. **Pay-now** → creates a **hosted Stripe Checkout Session**, returns `session.url` (browser redirects there; reverted from embedded Payment Element 2026-07-02). **Pay-by-invoice** → `invoiced` order + returns `/order/invoiced`. |
| `/api/stripe/webhook`       | POST   | Stripe signed webhook — marks order paid/expired/failed; on paid + `has_custom`, dispatches custom items to Intervlag |
| `/api/quote`                | POST   | Legacy direct-quote endpoint (multipart): builds Intervlag XML and inserts into `intervlag_orders` without going through Stripe. Still present, but the live custom-flag flow runs through cart + checkout now |
| `/api/upload-design`        | POST   | Multipart design-file upload to Supabase Storage bucket `design-uploads`. Returns a public URL the cart line carries through to checkout |
| `/api/checkout/request-quote` | POST | Cart Interceptor (Zone 3 + >2 kg): re-validates trigger, inserts `awaiting_shipping_quote` order (+ `ship_to` pseudo-line), then emails **(a)** the **business** (`QUOTE_NOTIFICATION_EMAIL`) the **Quotation PDF** (`renderQuotationRequest` cover + `Quotation-<ref>.pdf`) and **(b)** the **customer** a plain success notice listing items (`renderQuotationReceived`, no PDF/no pay). Redirects to `/order/awaiting-quote` |
| `/api/quote/[ref]/pay`      | POST   | (Vestigial) Stripe Checkout for the `quoted` total. Payment is now handled offline, so the customer email no longer links here; kept in the tree but unreachable from the quote flow |

> **No admin side.** There is deliberately no admin page or admin API. The
> Cart Interceptor quote is priced and settled **offline** (business reads the
> emailed `Quotation-<ref>.pdf`, then handles the carrier rate + bank transfer
> directly with the customer). A short-lived `/admin/quote/[ref]` +
> `/api/admin/quote` "optional pricing tool" existed earlier on 2026-06-23 and
> was **removed** — do NOT reintroduce an admin surface without an explicit
> owner request.

### Global UI shell (`src/app/layout.tsx`)

- Loads Webflow CSS (`/css/normalize.css`, `/css/webflow.css`,
  `/css/better-flags.webflow.css`)
- Fonts (see §10 for the 2026-07-09 rework):
  - Primary `Spacegrotesk` is **self-hosted woff2** from `/public/fonts/`
    (referenced by the `@font-face` blocks in `better-flags.webflow.css`, with
    the old Webflow-CDN `.ttf` kept only as a fallback `src`).
  - `Manrope` + `Montserrat` load via a single non-blocking Google Fonts CSS2
    `<link>` (`display=swap`). The old render-blocking `WebFont.load` JS and
    the unused **Inter** family were removed.
  - `SpaceGrotesk-Regular.woff2` is `<link rel="preload">`ed for first paint.
- Loads jQuery + Webflow's `webflow.js` (IX2 runtime) so Webflow-authored
  scroll/fade interactions still play
- Loads Swiper for carousels
- Renders `<WebflowInit />` + `<Cart />` once globally (Cart is the
  right-edge floating button + drawer, available on every page)

---

## 4. Data model (Supabase)

Tables live in the `public` schema. Generated typings: `src/lib/supabase/types.ts`.

### Catalog (mirrored from Webflow)

- `categories` — shared category taxonomy
- `products` — RTB products (`default_sku_id`, `product_features_html`)
- `skus` — RTB variants (`price_value`, `price_currency`, `main_image_url`,
  `more_image_urls`, `product_id` FK, `sku_code` catalog SKU, `weight_grams`
  shipping weight). Legacy `weight` numeric column kept until follow-up
  cleanup migration.
- `product_categories` — join
- `custom_flags` — top-level custom-flag definition (`category`, banner,
  details html, image arrays)
- `custom_flag_sizes` / `custom_flag_quantity_pricings` /
  `custom_flag_configurations` / `custom_flag_models` — option catalogs for
  the configurator. `custom_flag_sizes.weight_grams` is the per-size shipping
  weight; for Beach Flag sizes the value lives in
  `pricing-modules.ts#BEACH_FLAG_WEIGHTS_GRAMS` instead (column stays NULL).
- `custom_flag_size_options` / `_pricing_options` / `_configuration_options`
  / `_model_options` / `_accessory_options` — many-to-many joins linking
  each custom flag to the option subsets it offers
- `accessories` — shared accessories catalog (priced strings, not numbers,
  because Webflow stores them that way). Carries `sku_code` (catalog SKU,
  populated from Webflow's `sku` field) and `weight_grams` (integer shipping
  weight). Both nullable; cart line omits the SKU chip + weight annotation
  when NULL.
- `resources` + `resource_categories` — blog/article CMS. `resources.sort_priority`
  (integer, nullable — migration `0006`) is a **manual pin** for the `/resources`
  list: `listResources()` orders by `sort_priority` DESC (nulls last) **then**
  `published_at` DESC, so a higher value floats an article to the top without
  faking its date. NULL = unpinned (pure date order). Not sourced from Webflow —
  set it directly in Supabase. (First use: the locally-authored "water pollution"
  article `better-flags---ciclo-flags-article-water-pollution` is pinned with
  `sort_priority = 100` and keeps its true `2025-11-03` date + local hero image
  `/images/resource-pollution.webp`; `webflow_id = local-water-pollution`,
  `category_id` NULL.)

Each Webflow-sourced row carries `webflow_id` as a stable upsert key.

### Order tables (owned by this app)

- `stripe_orders`
  - `reference` (e.g. `BF-LZ12-AB3CDE`) — primary correlation key
  - `status`: `pending` | `processing_payment` | `paid` | `expired` |
    `failed` | `awaiting_shipping_quote` | `quoted` (plain-text column, no CHECK
    constraint). `processing_payment` is set when a delayed-notification payment
    method (iDEAL/Bancontact/SEPA/Klarna) completes checkout but funds haven't
    cleared yet — no fulfilment happens until `async_payment_succeeded` flips it
    to `paid` (see §6 webhook / `skills/stripe_integration.md`).
    `awaiting_shipping_quote` is set by the Cart Interceptor;
    `quoted` is a legacy value — with the admin pricing tool removed nothing
    in-app flips a row to `quoted` anymore (the quote is settled offline)
  - `amount_total_cents`, `currency`
  - `items` (JSON) — server-side snapshot of cart at checkout time (see
    `ItemSnapshot` in `src/app/api/checkout/route.ts`). The quote flow appends
    two pseudo-lines to this array: `{ kind: "ship_to", … }` (customer address,
    added at request-quote time — no schema column exists for it) and
    `{ kind: "shipping_quote", unitAmountCents }` (legacy — was appended by the
    now-removed admin pricing tool; no live code path adds it anymore).
    Consumers that render product rows filter to `kind` `rtb`/`custom`.
  - `stripe_session_id`, `stripe_payment_intent_id`
  - `customer_email`, `customer_name`
- `intervlag_orders`
  - One row **per custom flag line** of a paid order
  - `reference` = `<stripe-order-ref>-<line-index>`
  - `flag_slug`, `flag_name`, `customer_*`, `delivery_choice`
  - `selections` (JSON) — full configurator snapshot incl. uploaded design
    URL
  - `totals` (JSON) — subtotal, deliveryPrice, designPrice, total
  - `xml_content` (TEXT) — the rendered Intervlag XML payload
  - `status` defaults to `paid` (or `pending` for `/api/quote`)
- `ready_to_buy_items` — appears to be a legacy/duplicate Webflow collection
  still synced for back-compat; not read by current pages (they use
  `products` + `skus`).

### Storage

- Bucket `design-uploads` (public, 80 MB file size limit, created on demand
  by `ensureBucket()` in `/api/upload-design` and `/api/quote`)
- Path schema:
  - Cart upload: `cart-<base36-ts>-<rand>/<safeName>`
  - Quote upload: `<order-reference>/<safeName>`

---

## 5. Cart logic (`src/lib/cart.ts` + `src/components/Cart.tsx`)

### Storage

- `localStorage["bf-cart-v1"]` — JSON array of `CartItem`
- Cross-tab sync via native `storage` event; same-tab sync via custom
  `bf-cart-changed` event dispatched after every write
- `migrate()` upgrades pre-v2 entries (which had no `kind` discriminator)
  to RTB lines so older carts still load

### Two line shapes

```ts
type RtbCartItem    = { kind: "rtb",    skuId, productSlug, productName,
                        skuLabel, imageUrl, unitPrice, currency, quantity }
type CustomCartItem = { kind: "custom", flagSlug, flagName, imageUrl,
                        currency, quantity, selections, totals,
                        unitPrice, design }
```

`CustomCartItem.selections` now carries an **optional** `material:
CartOption | null` (Hemptex® / CiCLO®). Optional to keep legacy carts
deserializable. `CartLineItems#CustomRow` renders a "Material" row
when present.

### Merging rules

- **RTB**: adding the same `skuId` merges into the existing line
  (`quantity += payload.quantity`)
- **Custom**: every add creates a new line — configurations are unique and
  merging would obscure the differences

### Per-unit price for custom items

`unitPrice = total / quantity` rounded to 2dp. This is the value sent to
Stripe, so flat fees (configuration price, design service) are absorbed
into the per-unit amount and the Stripe charge matches what the user sees
in the cart drawer.

### UI (`src/components/Cart.tsx` + `src/app/checkout/page.tsx`)

- Floating button (fixed right-center, count badge)
- Slide-in drawer with `RtbRow` / `CustomRow` line components
  (extracted to `src/components/CartLineItems.tsx` and reused by the
  checkout page)
- `RtbRow` / `CustomRow` / `Badge` / `AccessoriesList` / `TrashButton`
  accept an **`onDark` prop** (`rowTheme()` palette switch) so the same
  rows render readably on the purple checkout summary panel: white
  names/prices, light-lavender labels, white badge chips, translucent
  dividers, lighter trash icon. The cart drawer keeps the default light
  theme.
- "Continue to Checkout" navigates to `/checkout`
- A purple `#5757DB` "← Continue Shopping" link (closes the drawer) sits
  top-right of the item list **and** the empty state — the empty branch
  renders its own copy with the same `margin: 22px 0 8px` placement, so
  there's always a way back even with an empty cart
- Broadcasts `CART_STATE_EVENT` (`bf-cart-state`, `detail.open`) on every
  open/close so fixed UI (the configurator quote bar) can slide out of the
  drawer's way — see §7 floating quote bar
- The dedicated `/checkout` page renders a two-column review surface
  (form sections left; items + totals + Place Order right), submits the
  full mixed cart to `/api/checkout`, and redirects to the returned
  Stripe URL
- Cross-component signal: any code can `window.dispatchEvent(new Event("bf-cart-open"))`
  (or call `openCart()`) to pop the drawer — used by both `ProductBuyForm`
  and the custom-flag `QuoteWidget` after "Add to Cart"

---

## 6. Checkout flow

### Add to cart

**RTB** (`src/app/product/[slug]/ProductBuyForm.tsx`)
- User picks size SKU + quantity → `addRtbItem({...})` → `openCart()`

**Custom** (`src/app/custom-flags/[slug]/QuoteWidget.tsx` +
`src/app/custom-flags/[slug]/Configurator.tsx`)
- The server-rendered configurator markup carries `data-fc-*` attributes
  on every option tile
- `Configurator` is a client island that wires click handlers for
  single-select / multi-select highlighting and the image gallery, and builds
  the multi-step accordion UI (see "Configurator UI — multi-step accordion")
- Image display (`.image-container`): the bundled Webflow size is
  `580×700`; overridden to `max-width:520px; height:624px` in the page's
  injected `<style>` (just a size trim — layout/frame/thumbnail strip
  unchanged). Lives in the sticky `.image-wrapper` left column
- `QuoteWidget` listens for clicks on `[data-fc-option]` document-wide,
  reads `data-fc-type`, `-id`, `-name`, `-price`, `-quantity`, `-image`,
  and maintains state for model / material / size / pricing /
  configuration / accessories / delivery / designService
- **Floating quote bar**: the `.next-step` widget pinned to the
  bottom-**right** (`inset: auto 2% 2% auto`) via inline styles that
  override the Webflow `.next-step` column layout + bottom-left anchor.
  Card layout: a two-line left column (uppercase flag-name eyebrow +
  build summary / "Choose your options" empty state), a faded gradient
  divider, a stacked price block (`€total` over `N items · excl. VAT`),
  and the **Next Step** button. The button's orange (`#e47944`) + white
  text are left to the Webflow `.next-step-button` / `.text-block-35`
  classes — only the surrounding layout/motion is styled here. Motion
  (entrance rise + hover lift + arrow nudge) lives in an injected
  `<style>` block under `.qw-bar` / `.qw-cta`.
  - Wrapped in a fixed positioning layer (separate element) that slides
    the bar out of view (`translateY(180%)`, opacity 0, pointer-events
    none) **while a full-screen overlay is open** — either the cart
    drawer or the nav menu — so it never covers the drawer's checkout
    button or the menu. Driven by two events: `CART_STATE_EVENT`
    (`bf-cart-state`, from `Cart.tsx`) and `NAV_STATE_EVENT`
    (`bf-nav-state`, from `Navigation.tsx`), each carrying `detail.open`
    on every open/close. `QuoteWidget` tracks them in `cartOpen` /
    `navOpen` and hides when `overlayOpen = cartOpen || navOpen`. The
    layer is kept separate from `.qw-bar` so its hide-transform doesn't
    fight the card's entrance/hover transforms.
  - Hides after a successful Add-to-Cart (`dismissed` set in
    `handleAddToCart`) and reappears when the shopper changes any
    selection (effect on model/material/size/pricing/configuration/
    accessories/designService).
- Totals are computed live:
  - `flagsSubtotal = qty * perFlag + configPrice` (0 until a tier is chosen)
  - `accessoriesTotal = Σ (accessory.price × accessory.quantity)`
  - `subtotal = flagsSubtotal + accessoriesTotal + designPrice`
  - `total = subtotal` — Delivery routing no longer carries a flat
    surcharge. The cost difference between Interflag NL and Chinese
    production is already baked into the per-piece prices from the PDF
    modules, so a separate "shipping" line would double-count.
    `deliveryPrice` stays in the `totals` object as `0` for back-compat
    with the cart line schema + Stripe metadata. The modal order
    summary no longer renders a Shipping row.
- **Accessory ↔ flag-quantity auto-sync**: the widget broadcasts a
  `FLAG_QTY_EVENT` (`bf-flag-qty-change`) on mount and whenever the chosen
  pricing tier changes (tier click or custom-quantity submit). Each
  `AccessoryCard` listens and, **if already selected (qty > 0)**, matches its
  quantity to the flag quantity — so "10 flags" → 10 of each selected
  accessory. Unselected accessories (qty 0) stay at 0. Clicking an accessory
  card to select it sets its qty to the current flag qty.
- "Next Step" opens a modal showing the order summary + optional design
  file picker. It's **gated**: disabled (muted, `cursor:not-allowed`) until
  every required selection the flag offers is made — model, material, size,
  quantity, configuration (each required only if rendered; Accessories +
  Design stay optional, delivery has a default). Clicking while incomplete
  shows "Please select a model, a size and a quantity." rather than opening an
  empty summary. Detection of which steps exist is done once on mount via DOM
  queries into the `available` state.
- On confirm: if a file was attached, it's POSTed to `/api/upload-design`
  first, the returned `{url, name}` is attached to the cart line, then
  `addCustomItem({...})` + `openCart()`

### Configurator UI — multi-step accordion

The configurator is presented as a **fold-by-step accordion**, built entirely
by the `Configurator` client island (no extra component file — the server still
renders the same option markup; the island wraps it on mount).

- Each server section tagged with `data-step` / `data-step-title` in `page.tsx`
  (Model, Material, Delivery, Size, Quantity, Configuration, Accessories) is
  moved into one `.bf-steps` stack and wrapped in an identical `.bf-step` card
  (`<h3>` heading → `<button aria-expanded aria-controls>` toggle + a
  `role="region"` collapsible body). All state is class-driven so card
  width/padding/spacing can't drift per card.
- **Design Your Flag is NOT a step** — it has no `data-step`, so the island
  skips it and it renders directly below the stack (Download Template + Hire
  Design Service always visible).
- **One open at a time**; height animates via the `grid-template-rows 0fr→1fr`
  trick (works with auto-height content incl. the Custom Quantity reveal). The
  right-edge indicator is a flag icon: points right when collapsed, flips left
  (accent purple) when open.
- **Auto-advance**: making a single-select choice collapses the current step and
  opens the next *visible* one (skips Delivery when hidden for Hemptex®).
  Multi-select Accessories never auto-advances.
- **Header summary**: once chosen, the header shows the value (`Sign (Square)`,
  `CiCLO®`, `S`, `25x`, `N added`) and the step marker's number becomes a ✓.
- **Step marker = flag pennant** (not a numbered circle): each marker is a
  swallowtail pennant on a pole, built with two `::before`/`::after`
  pseudo-elements behind the digit (CSS-only, in `page.tsx` `.bf-step-num`).
  Idle = sand pennant + neutral pole; **active** (open, not done) tints the
  pennant + ink accent-purple; **complete** fills pole + pennant accent, the
  digit becomes a white ✓ with a subtle `scale(1.06)` raise. The pseudo-elements
  sit at `z-index:-1` inside the badge's own stacking context so the digit/✓
  always paints on top and is never touched by the pennant `clip-path`. Footprint
  is ~30×28px so the header layout is unchanged. `Configurator.tsx` still writes
  the number/✓ into `.bf-step-num` via `textContent` — no JS/markup change.
- **No step locking**: every step is freely clickable/openable at any time,
  in any order. Completeness is enforced ONLY by the QuoteWidget's "Next
  Step" button gate (disabled + "please select …" message until required
  selections are made). Do NOT reintroduce `is-locked` gating on the
  accordion steps.
- Design tokens live once on `.bf-steps` (`--bf-radius/-pad-x/-pad-y/-gap/
  -shadow/-accent/...`). The bundled Webflow fixed widths (`584px` on
  `.spec-is_enterprise` / custom-quantity; the nested `.spec-types`/`.model-types`
  double-grid that pinned option cards to `184px`) are overridden in the page
  `<style>` so every card fills the shared `max-width:720px` centered stack and
  the Model/Material/Size option grids distribute evenly
  (`repeat(auto-fit, minmax(140px, 1fr))`).
- A11y: ARIA APG accordion pattern, `aria-expanded` toggled on open,
  `:focus-visible` outlines, decorative glyphs `aria-hidden`.

The QuoteWidget and `syncPrices()` are untouched by the accordion — collapsed
steps stay in the DOM, so their `data-fc-*` queries still resolve.

### Configurator step order (Beach Flags)

The configurator runs in this order:

1. **Choose Your Model** — Feather / Square (DB-driven, `flag.models`)
2. **Select Material** — Hemptex® or CiCLO® (static, in `page.tsx`).
   Hemptex card carries a "Learn More" link to
   `https://www.hemptex.earth/sustainability`. **UI = image-forward cards, the
   fabric image is the hero** (owner-picked final, 2026-06-17). Two cards locked
   **side by side** (`.collection-list-5:has(.material-option)` /
   `.model-types:has(.material-option)` → fixed `grid-template-columns:1fr 1fr`,
   never stacked up/down). Per card: a large `.material-image` (full width,
   `aspect-ratio:4/3`, `object-fit:cover`, hover lift) above a `.material-body`
   with the description (+ a Learn More on Hemptex — a plain underlined
   text link, `.material-learn-more`, NOT a pill button, with `margin-top:16px`
   so it clears the description). The brand name lives in a
   visually-hidden `.material-name` span (image already shows it; span kept for
   search/translation/screen-reader resilience). Selected state =
   brand-purple ✓ badge via `.material-option.selected::after` (plus the
   inherited `.model-option.selected` purple border/bg). Brand images
   `public/images/material-{ciclo,hemptex}.png` were `sharp`-trimmed to remove
   the transparent margin (671×494 → 535×393), then **`sharp`-cropped again to
   square the corners** (535×393 → 489×347): the PNGs had a ~23px transparent
   rounded-corner inset baked in (no CSS `border-radius` on `.material_img` — the
   rounding lived in the asset), so 23px was cropped off each edge and the alpha
   flattened, leaving hard square corners (owner-requested 2026-06-19). NO card
   background fill (earlier grey `#f3f0ea` removed). CSS overrides the bundled `.model-option` (fixed
   `height:196px`/width/centering). CiCLO copy translated Dutch→English
   ("Biodegradable polyester fabric (110 g/m²) with up to 98% print
   show-through.") to read parallel to Hemptex. `data-fc-id`/`data-fc-name`
   untouched → selection logic + `.selected` highlighting unchanged. Deferred
   (owner skipped): real keyboard/radio a11y (`role=radio`+`aria-checked`) —
   cards are still click-only divs. (History: briefly tried minimal radio
   cards, reverted to image-forward per owner.) Verified live 2026-06-17.
3. **Delivery Routing** — visible **only when CiCLO® is selected**. Two
   cards:
   - `5 Days · NL Production (Interflag)` — `data-fc-id="express"`, no
     surcharge (price difference is in the per-piece module table)
   - `3 Weeks · Chinese Production` — `data-fc-id="standard"`, free,
     highlighted with a green "€ · Most cost-effective" badge that fades
     when the user picks the Interflag option (via CSS `:has()`)
   Hemptex hides this step and the QuoteWidget locks delivery to
   `{ id: "standard", name: "3 Weeks – Hemptex NL Production", price: 0 }`
   so downstream Intervlag routing still works.
4. **Select Size** — DB-driven (`flag.sizes`) for beach flags; code-driven
   (`rect.sizes`) for rect flags. For rect flags the step is **route-gated**:
   `Configurator.tsx` `syncSizes(route)` hides any size the resolved production
   route can't fulfil (via `rect.sizesFor(route)`) and deselects a now-invalid
   size. E.g. the Mast Flags India route (`hemptex-overseas`) shows only 100×150
   & 150×225 of the 6 sizes; every size stays visible until a route is picked.
5. **Quantity & Pricing** — DB tiers rewritten live by
   `syncPrices()` (see §6.1). Preset tiers + the Custom Quantity card are one
   mutually-exclusive group (`bindSingleSelect(..., groupRoot=true)`); the
   custom input/Submit is shown only while that card is selected (enforced via
   inline style in JS, since Webflow's `.w-form` handling can re-reveal it).
6. **Configuration** — accordion step. (Beach Flags = Base Configuration radios;
   rect flags = code-driven **Finishing**.) For Mast Flags this step is **Step 5
   Finishing** and is **size-gated**: Rope & Loop shows for all sizes, while
   Clips + Grommets (`minSize: "100x150"`) are hidden below 100×150 cm. The gate
   lives in `Configurator.tsx` `syncFinishing()` (driven by `data-fc-min-size`),
   and clears a gated-out `.selected` finishing from the QuoteWidget via the
   `CONFIG_RESET_EVENT` window event — see the 2026-06-30 "Step 5 Finishing
   size-gating" changelog entry.
7. **Accessories** — accordion step (optional, multi-select)
- **Design Your Flag** — rendered directly below the accordion, not a step

### 6.1 Dynamic pricing sync (`src/lib/pricing-modules.ts`)

The PDF "Developer Implementation Document: Beach Flags & Accessories"
defines three price modules and a standalone accessories list, all
encoded verbatim in `src/lib/pricing-modules.ts`:

- `PRICE_MODULES.china` — Module 1, CiCLO® Made in China, 3 weeks
- `PRICE_MODULES.interflagNl` — Module 2, CiCLO® Made in NL (Interflag),
  5 working days
- `PRICE_MODULES.hemptexNl` — Module 3, Hemptex® NL, 3 weeks
- `MODULE_4_ACCESSORIES` — 11 standalone accessories with fixed prices
- `HARDWARE_ADDONS` — per-module hardware checkboxes (China: Frame
  +€22.95 / Bag +€8.50; NL: Frame Only +€24.95 / Full Set +€38.95).
  Defined but **not yet rendered** — see §10.
- `STITCH_FEE_HEMPTEX` — placeholder (PDF says rule applies to Hemptex
  only but doesn't quote an amount; currently `0`)

`resolveModule(material, deliveryId)` picks the active module:

- `hemptex` → `hemptexNl` (any delivery)
- `ciclo + express` → `interflagNl`
- `ciclo + standard` → `china`
- `ciclo + (none)` → `null` (forces the user to pick a routing)

`Configurator.tsx#syncPrices()` runs in a microtask after any
model/material/delivery/size click and rewrites each quantity tier
card's `data-fc-price` + visible `.quantityprice` text from the matching
PDF row. While selections are incomplete it adds `.is-disabled` to the
tier cards and shows `—` so the customer never anchors on a stale
price. After the rewrite it dispatches a synthetic click on any
already-selected tier so the QuoteWidget re-reads the new price.

Matching helpers:
- `toShape(modelName)` — substring match on `feather`/`square`
- `toSize(name, miniLabel)` — substring match on `small/medium/large`
  or word-boundary regex on `\bS\b`/`\bM\b`/`\bL\b`
- Ordinal fallback in `syncPrices` — 1st spec-option = small, 2nd =
  medium, 3rd = large — so unconventional DB labels still resolve
- `getTierPrice(module, shape, size, qty)` snaps to the largest tier
  ≤ requested quantity, so non-canonical quantity tiers from the DB
  (e.g. `3`, `20`) still resolve to a sensible PDF price

### 6.2.1 Download Template tile (Design Your Flag)

The "Download Template" tile inside the **Design Your Flag** panel is now a
client component (`src/app/custom-flags/[slug]/DownloadTemplate.tsx`) backed by
a registry (`src/lib/templates.config.ts`). Replaces the previous static
`<div id="file-1" className="design-option">` markup.

> **Template coverage (live).** The tile now resolves three combinations, all
> through the *same* `DownloadTemplate.tsx` + `templates.config.ts`:
> - `feather × ciclo` — S/M/L (80×220, 80×315, 90×430 cm). Spec: [`skills/designconfig-bffeather.md`](skills/designconfig-bffeather.md).
> - `feather × hemptex` — S/M/L (60×230, 70×330, 70×430 cm). Spec: [`skills/designconfig-hemptexfeather.md`](skills/designconfig-hemptexfeather.md).
> - `square × hemptex` — S/M/L (85×200, 85×305, 85×410 cm). The **first `square` model branch**. Spec: [`skills/designconfig-hemptexsquare.md`](skills/designconfig-hemptexsquare.md).
>
> Matchers updated: `toTemplateModel` now maps `feather`/`event` → `feather`
> and `square`/`sign` → `square`; `toTemplateMaterial` now accepts `hemptex`
> (material `data-fc-id`) alongside `ciclo`. The component reads the selected
> material's display name live so the modal title + spec list are
> material-agnostic (no more hardcoded "CiCLO®"), and renders a **Top corner
> radius** spec row when the resolved spec carries `cornerRadiusCm` (square
> only). Eligibility, format picker, HEAD-probe download, and the
> incomplete/unsupported messaging are unchanged.
>
> Source pattern PDFs live in `C:\Users\Ken\Downloads\betterflags\`
> (`Pattern Beachflag Event {S,M,L} …` and `Pattern Beachflag Sign {S,M,L} …`).
> These are **contour-only** files: black = cut line (*snijlijn*), red = bleed
> (*afloop*, just outside the cut). They carry **no embedded dimension text,
> DPI, color profile, or safe-margin annotation** — dimensions are read from the
> filenames as **height × width**. Event shape = feather swoop (curved top,
> sleeve up the left edge + over the curve). Sign shape = rectangle with a single
> rounded top-left corner, sleeve up the left edge. The Hemptex® PDFs are copied
> to `public/templates/feather/hemptex/{S,M,L}/` and
> `public/templates/square/hemptex/{S,M,L}/`. **`.ai`/`.psd` source files are
> not yet supplied** for the Hemptex® combinations — all three format slots
> point at the PDF placeholder (marked `TODO` in the registry); the
> bleed/safe-margin/sleeve-width/DPI/color-profile/corner-radius values are
> sensible defaults mirrored from the CiCLO® feather entries and likewise
> flagged `TODO: confirm` with the supplier.

- **Registry** (`templates.config.ts`) keyed by `model → material → size`,
  carrying `widthCm/heightCm`, `sleeveSide` (left), `sleeveWidthCm`,
  `bleedMm`, `safeMarginMm`, `dpi`, `colorProfile`, plus per-format `files`
  URLs and `downloadFilename`. Data was lifted directly from the official
  template PDFs (S = 80×220, M = 80×315, L = 90×430 cm — full canvas
  including the "elastiek" pole-sleeve allowance on the left). Dutch terms:
  *snijlijn* = cut line, *afloop* = bleed, *veilige marge* = safe margin,
  *elastiek* = elastic sleeve band.
- **Scope this iteration**: `feather × ciclo × {S, M, L}` only. Other
  model/material combinations get `null` from `resolveTemplate()` → tile
  stays disabled. Add new combinations by extending the registry; no UI
  change required.
- **Eligibility gate** (read live from the existing configurator DOM):
  model contains "feather", material `data-fc-id` = `ciclo`, size resolves
  to S/M/L (matches `data-fc-name` / `.actual-size` text; ordinal-position
  fallback so non-canonical DB labels still work). Ineligible →
  `aria-disabled`, `cursor:not-allowed`, hint copy "Select model, material
  and size to download your template." Eligible → cursor pointer.
- **Format picker**: click opens an absolutely-positioned 3-button popover
  (AI / PSD / PDF) below the tile. Picker closes on outside `mousedown` /
  `Escape`. Keyboard: Enter/Space toggles, ARIA `menu`/`menuitem`,
  `aria-haspopup` + `aria-expanded` on the tile.
- **Download**: HEAD-probes the URL first, then triggers a client-side
  download via an injected `<a download>` anchor with the registry's
  `downloadFilename`. Missing-file responses surface a small inline error
  ("Template file not found …") rather than a zero-byte download. HEAD
  failures (CORS / 405) fall through to the optimistic download.
- **Assets** live at `public/templates/feather/ciclo/{S,M,L}/
  BetterFlags_Feather_CiCLO_{S,M,L}_<dims>.pdf`. **Genuine `.ai`/`.psd`
  files are NOT yet provided** — all three format slots currently point at
  the PDF as a placeholder so the UX is fully wired. When the real source
  files arrive, drop them into the matching folders and update the
  `files.ai` / `files.psd` + `downloadFilename.*` entries in
  `templates.config.ts`. Marked `TODO` in the registry file.
- **Discrepancy logged in the registry**: PDF widths (80/80/90 cm) declare
  the *full canvas including the sleeve allowance*, while
  `pricing-modules.ts` advertises the *visible flag* width (e.g. 60×240
  for Interflag NL feather small). Not a conflict — different views of the
  same physical product. No UI copy was changed.
- **No interference with existing state**: the tile keeps the
  `.design-option` class so `Configurator.bindSingleToggle(".design-option")`
  still toggles its `.selected` highlight harmlessly, and the QuoteWidget
  continues to ignore the tile (it has no `data-fc-option`). The "Hire
  Design Service" tile next to it is untouched.

### 6.2 Standalone accessories (PDF Module 4)

**Rect-flag accessories are fully DB-driven (Mast Flags, owner correction
2026-07-01).** Rectangular flags (Mast Flags, Vertical Banner) render their
DB-linked accessories **only** — the `accessories` catalog rows joined via
`custom_flag_accessory_options`, exposed as `flag.accessories`. There is
**no hard-coded accessory list** (the earlier `RectConfig.accessories` /
`RectAccessory` / `MAST_ACCESSORIES` code was removed) and **no** beach-flag
Module-4 PDF merge/fallback for rect flags. In `page.tsx` the accessories
branch keys off `rect` truthiness (not any removed field): when `rect` is
truthy it maps `flag.accessories` straight through `AccessoryCard` with the
real DB fields (`imageUrl`, `price`, `discount`, `discountedPrice`,
`details`, `skuCode`, `weightGrams`). For rect flags the accessories step is
**always rendered** (unlike the beach path) so it always shows up as an
accordion step: when `flag.accessories` is non-empty it maps the DB rows
through `AccessoryCard`; when the DB list is **empty** the step still renders
with a temporary muted placeholder label reading **"Accessories for this flag
are coming soon."** in place of the card list (placeholder stays until
accessories are linked).
Mast Flags is now linked to three existing catalog accessories in
`custom_flag_accessory_options` — **Wall mounting beach flag 0°/25°/90°**
(each €10.40, with real price, image, and details from the DB). Vertical
Banner has no such links yet, so its accessories step renders the
"Accessories for this flag are coming soon." placeholder. Beach flags (`rect` falsy) keep the
DB + Module-4 merge/fallback below unchanged (empty → the beach step is still
skipped via `all.length === 0`).

`page.tsx` renders the DB accessories as the **base list** (because
each carries an image + description Webflow seeded into Supabase) and
**overrides each price** with the matching PDF Module 4 value when
names match (case- and whitespace-normalised). This eliminates the
duplicate cards we'd see when the same SKU lived in both lists. PDF
SKUs that aren't present in the DB are appended at the end as bare
cards (no image, no description) so the catalog is complete.

**SKU now rendered on every accessory card (2026-06-22).** The match
helper (`matchPdf`) returns `{ price, sku }` and stamps **both** the PDF
Module 4 price AND its SKU onto the matched DB card (`skuCode: a.skuCode
?? pdf.sku` — a real, populated `accessories.sku_code` still wins). The
bare uncovered cards already carried their SKU. `AccessoryCard.tsx`
renders the SKU beneath the name as a low-contrast monospace chip
(matching `CartLineItems#SkuChip` styling) whenever `accessory.skuCode`
is present. This surfaces the 11 Module-4 codes (ACC-BASE-BLK … ACC-ROTOR)
in the listing even though Webflow/Supabase `accessories.sku_code` is
still 0/20 populated. Note: the SKU is **display-only** on the card — the
`ACCESSORY_EVENT` payload still carries only id/name/price/image/quantity,
so accessory SKUs do not yet flow into the cart line / Stripe metadata.

Each card (`AccessoryCard.tsx`) owns its own quantity state, supports
+/- stepping, and broadcasts `bf-accessory-change` (`ACCESSORY_EVENT`)
events the QuoteWidget aggregates into the order total (`price × qty`
per accessory). It also listens to `FLAG_QTY_EVENT` to auto-match a
selected accessory's quantity to the flag quantity (see §6).

**`Configurator.tsx` also subscribes to `ACCESSORY_EVENT`** so the
Accessories accordion step lights up (marker → ✓/complete) the instant the
first piece is added and dims again at zero. This event — not the DOM — is
the source of truth: the `.accessory-qty` text lags one React render behind
the click, and a card-tap toggle doesn't match the `onSelect` click selector,
so reading the DOM in `summarize()` would see a stale/zero count. The island
keeps a `Map<id, qty>` fed by the event (so multi-accessory totals and later
deselects are correct) and only falls back to the DOM count before any event
has fired (e.g. a restored cart with accessories pre-selected).

### Review on `/checkout`

- Cart drawer's "Continue to Checkout" button calls `router.push("/checkout")`
- `src/app/checkout/page.tsx` is a Webflow-style sectioned form. Left
  column:
  1. **Customer Info** — email (validated, used as Stripe prefill)
  2. **Shipping Address** — full name, street, city, state, zip, country
     (NL default; 20 allowed countries match the Stripe session config).
     Ends with a **"Billing address same as shipping" checkbox** (shown for
     **non-business** orders only); unchecking it reveals a **Billing Address**
     card below. This billing form is **UI-only** — Stripe captures the real
     billing address on its payment step, so `billing` is NOT sent to
     `/api/checkout` for B2C (payload `billingAddress` stays `null` unless it's
     a business order). Business orders use the separate **Invoice Address**
     flow under "Order as a business" instead (same `billing` /
     `billingSameAsShipping` state, but that one IS submitted).
  3. **Shipping Method** — currently shows "No shipping methods are
     available for the address given." Stripe collects shipping on its
     hosted page once the user proceeds.
  4. **Payment Info** — card / expiration / CVC fields rendered for
     visual completeness but **disabled with a note that Stripe handles
     payment**.
- Sticky right column (`320–460px`) is the **purple Order Summary panel**
  styled to match the configurator modal (QuoteWidget): `#5757DB`
  background, white text, torn-ticket zigzag bottom edge (same clip-path
  math, hoisted to module constants `ZIGZAG_TEETH`/`ZIGZAG_DEPTH`/
  `zigzagClipPath`). Contents, top to bottom:
  - "← Continue shopping" link sits **above** the panel
  - "Order Summary" heading + item-count badge
  - **every cart line** rendered inside the panel via the shared
    `RtbRow`/`CustomRow` components with `onDark` (inline quantity for
    RTB, trash for both) — item prices right-align with the totals below
  - totals rows (items subtotal, design service, express delivery,
    **Order costs** [flat €25, shown only when the cart has ≥1 custom line —
    see §18], cart weight, shipping, VAT, total) + "excl. VAT" note. The
    Order costs fee is display-only here (mirrors `totals.orderFee`); the
    server adds it authoritatively, so it also lifts the VAT base + 1%
    donation to match the charged amount.
  - "1% donation to planet earth" line (1% of total, incl. the Order costs
    fee) + 1% For The Planet logo
  - orange **Place Order** button + error message below the panel
  - Known nit: with many items the sticky panel can grow taller than the
    viewport (no internal scroll yet)
- Empty-cart state shows links to `/ready-to-buy` and `/custom-flags`
- "Place Order" posts the full mixed cart **plus the entered email** to
  `/api/checkout` (single request — RTB + custom in the same Stripe
  session). Email forwards to Stripe as `customer_email` so the user
  doesn't retype it.

### Submit (`/api/checkout`)

POST body: `{ items, customerEmail? }`. The optional `customerEmail` is
email-format-validated server-side and, if present, forwarded to Stripe
as `customer_email` to prefill the hosted page.

1. Validate `items[]` is non-empty
2. Split into RTB and custom subsets
3. For RTB: re-fetch SKUs from Supabase and **trust only the DB price**
   (client-supplied unitPrice ignored). Builds line items with
   `unit_amount` from `sku.price_value * 100`.
4. For custom: trusts the client-computed `unitPrice` (same trust model
   `/api/quote` uses — custom permutations don't map to fixed SKUs).
   Stripe `product_data.metadata` captures `kind: "custom"`, `flag_slug`,
   model/size/configuration/delivery/design_service names, `design_url`.
   Description is capped at 480 chars (Stripe limits at 500).
5. Generate a `reference` like `BF-<base36-ts>-<6chars>`
6. **Insert `stripe_orders` row (status `pending`) before** creating the
   PaymentIntent, so the webhook can match by `metadata.reference`. The items
   snapshot — including a **`ship_to` pseudo-line** (a PaymentIntent doesn't
   carry the address back) — is stored as JSON in `stripe_orders.items`;
   B2B/VAT fields are promoted to columns.
7. Create a Stripe **PaymentIntent** (NOT a Checkout Session — migrated to the
   embedded **Payment Element** 2026-06-27):
   - `amount: grandTotalCents` (goods + shipping + VAT), `currency: eur`
   - RTB carts: `automatic_payment_methods`. Custom carts: explicit method list
     minus SEPA (`CUSTOM_ORDER_PAYMENT_METHODS`).
   - `metadata`: `reference`, `has_custom`, shipping + VAT breakdown;
     `receipt_email` when present.
8. Persist `stripe_payment_intent_id` back onto the row.
9. Return `{ clientSecret, reference }` — the embedded Payment Element on
   `/checkout` confirms on-page and redirects to `/order/success`.
   (Pay-by-invoice + Cart Interceptor still return `{ url }`.)

### Stripe webhook (`/api/stripe/webhook`)

- Verifies signature using `STRIPE_WEBHOOK_SECRET`
- `runtime: "nodejs"`, `dynamic: "force-dynamic"` — no caching
- **Async-payment aware (2026-06-25).** On `checkout.session.completed` it
  branches on `session.payment_status`:
  - `paid` / `no_payment_required` (cards, wallets) → `fulfilOrder()` now.
  - `unpaid` (delayed methods: iDEAL/Bancontact/SEPA/Klarna) → set status
    `processing_payment`, store intent/email/name, send **nothing** (no invoice,
    no Job Order, no Intervlag). Fulfilment waits for
    `checkout.session.async_payment_succeeded` → `fulfilOrder()`.
  - `async_payment_failed` / `expired` → status `failed` / `expired`.
  `fulfilOrder()` is the single shared paid-path (idempotent compare-and-set +
  invoice + Job Order + Intervlag). See `skills/stripe_integration.md` §4. The
  bullets below describe what `fulfilOrder()` does once payment is confirmed.
- On confirmed payment (`fulfilOrder`):
  - Sets `stripe_orders.status = "paid"`, fills `stripe_payment_intent_id`
    + customer email/name
  - Loads the order row once (`items, amount_total_cents, currency`) and
    emails the customer their **order-confirmation / invoice** for EVERY
    order (RTB or custom) via `sendCustomerInvoiceEmail`
    (`src/lib/customer-invoice.ts`) — styled like the purple `/checkout`
    Order Summary panel, with a matching `Invoice-<ref>.pdf` attached
    (rendered by `src/lib/customer-invoice-pdf.ts`, base64 logo embedded;
    best-effort, drops the attachment on failure). Shipping zone/eur/kind +
    total weight come from `session.metadata`; ship-to from
    `collected_information.shipping_details`. Best-effort: a send failure
    logs but never blocks the paid update or the Intervlag dispatch. (The
    customer invoice is the shopper-facing receipt; the Job Order below is
    the production-facing assignment.)
  - If `metadata.has_custom === "1"`: filters the loaded items to custom
    lines, emails the **Job Order** to production (`sendJobOrderEmail`),
    then for each line calls `dispatchCustomToIntervlag`:
    1. Build SKU parts (`buildSkuParts`) → format as
       `RV-115-150x100-3-14-[FRAME+BAG]`
    2. Read shipping address from
       `session.collected_information.shipping_details` (Stripe API
       2026-04-22 location), fall back to `customer_details.address`
    3. Pick shipping method (`pickShippingMethod`) — "DHL voor 12 uur"
       for express in NL/BE, otherwise plain "DHL"
    4. Render XML via `buildIntervlagXml`
    5. Insert into `intervlag_orders` with reference `<order-ref>-<idx+1>`
  - Dispatch loop is sequential with per-item try/catch — a failed line is
    logged but doesn't stop other lines
- On `checkout.session.expired` / `async_payment_failed`: flip status
  accordingly

### Success/cancel pages

- `/order/success` retrieves the session via the Stripe API and shows the
  total + email + reference. **Defensive backstop**: if the webhook hasn't
  fired yet and `session.payment_status === "paid"`, it also flips the
  `stripe_orders` row to paid here (async methods are NOT flipped — they stay
  in `processing_payment` until the webhook clears them). The `ClearCartOnMount`
  client component clears `localStorage["bf-cart-v1"]`.
  - **Payment-processing state (2026-06-25):** when a delayed-notification
    method (iDEAL/Bancontact/SEPA/Klarna) returns here `unpaid`, the page
    renders a distinct amber **"Payment processing"** variant (⏳ icon, "we'll
    email you once it clears, no action needed", "Order total:" instead of
    "Total charged:") rather than claiming the order is complete. Cart is still
    cleared (the order exists). Driven by a `processing` flag =
    `payment_status !== "paid" && !== "no_payment_required"`.
- `/order/cancelled` — friendly cancel page; cart is left intact.

---

## 7. Intervlag integration (`src/lib/intervlag-skus.ts` + `intervlag-xml.ts`)

SKU format: `PRODUCT-MATERIAL-SIZE-QUANTITY-TURNAROUND-[FINISHING]`

- Product codes: `RV` (rechte vlag), `BN` (banier), `ST`, `PD`, `SP`, `BF`
  (beachflag)
- Material: 115 gsm default, 230 gsm for beach/kiosk flags
- Size: literal `WxH` for non-beach, presets `S/M/L/XL` for beach
- Turnaround: 14 days standard, 3 days express
- Finishing: bracketed `+`-joined tokens from
  configuration (`Flag + Frame` → `FRAME`, `Luxury Set` →
  `FRAME+BAG`) and accessories (table in `intervlag-skus.ts`)

**Status**: the slug→product, material, finishing, and accessory token
mappings are marked `TODO(intervlag): confirm` in the source. Treat them
as placeholders pending Intervlag's official mapping sheet.

XML structure (`buildIntervlagXml`): `<order_detail>` with `<id>`,
`<quantity_production_items>`, `<production>` (one `<item>` per line
including `<sku>`, `<brandtag>`, `<cpdf_url>`, `<id_reference_label>`),
and a `<shipping>` block (method + packaging + full address).

---

## 8. Webflow → Supabase sync (`scripts/sync-webflow.ts`)

Run with `npm run sync`. Pulls each Webflow collection (IDs hard-coded at
the top of the file), maps fields, and upserts into the corresponding
Supabase table keyed by `webflow_id`. A second pass resolves cross-table
references (Categories MultiRef, Custom Flag option collections via the
`_options` join tables).

Collections synced:

- categories, products, skus
- customFlags, customFlagSizes, customFlagPricings, customFlagConfigs,
  customFlagModels
- readyToBuy (legacy mirror), accessories
- resources, resourceCategories

The sync uses the Supabase service-role key — never run it from the
browser.

---

## 9. Notable client components

- `WebflowInit` (`src/components/WebflowInit.tsx`) — kicks Webflow's IX2
  runtime after hydration so `data-w-id` interactions replay
- `Navigation` — transparent at top of `/` and `/resources/[slug]`, fades
  to solid on scroll; mobile menu locks body scroll while open
- `Footer` — static
- `CustomFlagHoverList` (home page) — fancy hover-driven preview list
- `VsTabs` (sustainability page) — tabbed comparison
- `Cart` — see §5

---

## 10. Known gaps / open items

1. **Intervlag mapping placeholders** — multiple `TODO(intervlag): confirm`
   markers in `src/lib/intervlag-skus.ts`. Production parity requires
   Intervlag's official spec.
2. **`/api/quote` legacy path** — bypasses Stripe entirely (inserts
   directly into `intervlag_orders` with `status: "pending"`). It's not
   wired to any current UI and there is no admin surface to drive it;
   candidate for deletion.
3. **`ready_to_buy_items` table** — synced from Webflow but unused by the
   current pages (which read `products` + `skus`). Decide whether to drop
   the table + sync step.
4. **Address parsing for Intervlag** — Stripe returns `address.line1` as a
   single string. The webhook stores it into `streetName` and leaves
   `houseNumber` blank. If Intervlag rejects orders without a house
   number, we'll need to split `line1`.
5. **Webhook idempotency — ADDRESSED (2026-06-25).** Fulfilment can now be
   triggered by two events (`checkout.session.completed` for sync methods,
   `checkout.session.async_payment_succeeded` for delayed ones) plus Stripe
   retries, so the webhook guards twice: (a) `fulfilOrder()` flips status to
   `paid` via an atomic compare-and-set (`.neq("status","paid")` + `.select()`)
   and bails before any side effect if zero rows were claimed; (b)
   `intervlag_orders.reference` is now UNIQUE (migration `0004`) and the dispatch
   upserts with `onConflict: "reference", ignoreDuplicates: true`. Net: no
   duplicate invoice/Job Order/Intervlag dispatch on re-delivery. See
   `skills/stripe_integration.md` §4.3.
6. **No README content** — `README.md` is currently a single line.
7. **Hardware add-on triggers not rendered** — `HARDWARE_ADDONS` in
   `src/lib/pricing-modules.ts` encodes the PDF's per-module per-flag
   surcharges (China: Frame +€22.95 / Bag +€8.50 independent
   checkboxes; NL: Frame Only +€24.95 / Full Set +€38.95 mutually
   exclusive) but the configurator UI doesn't render them yet. Adding
   them needs a routing-aware client component plus QuoteWidget state
   so the per-flag surcharge flows into totals + cart. Full
   implementation spec at
   [`skills/hardwareAddons.md`](skills/hardwareAddons.md).
8. **Stitch fee for Hemptex** — PDF says a stitching fee applies only
   to Hemptex but doesn't quote the amount. `STITCH_FEE_HEMPTEX` is
   `0` until the rate is provided. Tracked in
   [`skills/pricingModulesAudit.md`](skills/pricingModulesAudit.md)
   alongside the broader PDF-vs-code audit.
9. **Beach-flag–only logic on a shared route** — the new
   Material/Routing/Pricing-module logic in `Configurator.tsx` and
   `page.tsx` is currently applied to every `/custom-flags/[slug]`
   page. Works fine for non-beach flags (matchers return `null` →
   prices stay disabled with `—`), but the Material Select section
   itself renders unconditionally. If non-beach products need a
   different flow, gate the Material/Routing sections on
   `flag.category === "flags"` or a similar discriminator.
10. **Per-product weight — IMPLEMENTED (2026-06-15).**
    `weight_grams integer NULL` columns added to `skus`, `accessories`,
    and `custom_flag_sizes` via
    `supabase/migrations/0003_sku_and_weight.sql`. The Webflow sync now
    reads a `weight-grams` field on each collection; values land directly
    in the DB. Beach Flag weights live in
    `pricing-modules.ts#BEACH_FLAG_WEIGHTS_GRAMS` (Feather+Square,
    S/M/L = 200/300/400 g — owner confirmed Square = Feather per size).
    `src/lib/format-weight.ts#formatWeight()` is the canonical display
    helper. Cart line renders "≈ X g/kg per piece" when weight is
    present. `/api/checkout` puts `weight_grams` in each line's
    `product_data.metadata` and aggregates to `metadata.total_weight_grams`
    on the session — primed for the shipping rate matrix consumer in
    [`skills/weightAndShipping.md`](skills/weightAndShipping.md).
    PDF's `weight_kg` mandate intentionally overridden in favour of
    integer grams (no float drift on bracket comparisons). Open
    follow-ups: (a) accessory weights still need owner-supplied values
    in Webflow (column ships NULL — cart treats as "no weight known");
    (b) RTB `skus.weight` legacy numeric column kept for now, schedule
    a follow-up migration to drop it once nothing reads it; (c)
    Intervlag XML weight field still not added (PDF doesn't confirm
    their spec accepts one). Full spec at
    [`skills/unit_measurement.md`](skills/unit_measurement.md).
11. **SKU convention — IMPLEMENTED (2026-06-15).** Migration
    `0003_sku_and_weight.sql` added `accessories.sku_code text NULL`.
    Beach Flag SKUs (the 6 `BEACH-EXP-{FE|SQ}-{S|M|L}` codes) live as
    literals in `pricing-modules.ts#BEACH_FLAG_SKUS`. New
    `src/lib/catalog-sku.ts#buildCatalogSku()` is the deterministic
    builder; `QuoteWidget` calls it at Add-to-Cart for every Beach Flag
    line. RTB cart lines pass through whatever `skus.sku_code` carries.
    Cart line shapes (`RtbCartItem`, `CustomCartItem`) gained optional
    `catalogSku` + `weightGrams` fields. `CartLineItems#RtbRow` and
    `#CustomRow` render a low-contrast monospace SKU chip beneath the
    product name when present. `/api/checkout` puts `catalog_sku` in
    each line's Stripe `product_data.metadata` (and into
    `stripe_orders.items` via the existing snapshot). Catalog SKU is
    intentionally NOT embedded in Intervlag XML — `buildIntervlagXml`
    is untouched. Follow-up: owner must populate `accessories.sku` in
    Webflow with the 11 PDF codes for the column to fill on next sync.
    Full spec at [`skills/skuSetup.md`](skills/skuSetup.md).
12. **Shipping rate matrix — IMPLEMENTED (2026-06-16).** PDF page 10
    Zone × Weight bracket matrix now lives in
    `src/lib/shipping-rates.ts#SHIPPING_RATE_BRACKETS` (verbatim from
    PDF), country → zone classifier in `src/lib/shipping-zones.ts`,
    `cartTotalGrams()` helper in `src/lib/cart.ts`. `/checkout`
    renders live Cart weight + Shipping rows in the purple Order
    Summary panel, recomputes on country change, and gates Place
    Order behind an amber "Manual shipping quote required" banner
    when route hits Zone 3 + >2 kg. `/api/checkout` recomputes
    server-side, drops `shipping_address_collection`, creates a
    Stripe Customer with shipping pre-filled, and adds a single
    `shipping_options` entry. Carrier-rate cells (Zones 1+2 at
    2–10 kg) proceed at €0 with a transparent "Carrier rate — billed
    after order" label. Owner-locked Decisions #1–#7 documented in
    [`skills/weightAndShipping.md`](skills/weightAndShipping.md). Cart
    Interceptor follow-up (§13) is still open — the matrix PR only
    shows the disabled banner; the real Request Quote workflow isn't
    wired yet.
13. **Cart Interceptor / invoice-only mode — quotation delivered at REQUEST
    time (2026-06-23, final).** Customer hits Zone 3 + >2 kg → Request Shipping
    Quote → `/api/checkout/request-quote` inserts an `awaiting_shipping_quote`
    row (+ `ship_to` pseudo-line) and **immediately emails two parties**:
    (a) the **business** (`QUOTE_NOTIFICATION_EMAIL`; `okapokafernado@gmail.com`
    for testing, set `contact@betterflags.eu` in prod) gets the
    **`Quotation-<ref>.pdf`** attached (built from the order by
    `src/lib/quotation.ts` + `quotation-pdf.ts`, styled to match the owner's
    reference `2026-0006.pdf`) + a `renderQuotationRequest` cover note — the
    owner acts on this; (b) the **customer** gets a plain `renderQuotationReceived`
    success notice listing the items they ordered — **no PDF, no payment link**.
    At request time the PDF total = items subtotal (shipping not priced;
    handled offline — IBAN is on the PDF). **There is no admin UI.** Once the
    business has the quotation PDF it prices the carrier rate and follows up
    with the customer entirely **offline** (email + bank transfer). The order
    row stays `awaiting_shipping_quote`; no in-app step flips it to `quoted`.
    `/quote/[ref]` + `/api/quote/[ref]/pay` remain in the tree but are unused
    (no Pay-Now in the flow). `renderQuoteRequest` / `renderQuoteReady` /
    `renderQuotationCopy` in `email-templates.ts` are orphaned (defined, never
    imported — kept exported for reference only). Full design in
    [`skills/jobOrderEmail.md`](skills/jobOrderEmail.md).
    **Still deferred — NOT implemented:** the mandatory legal-compliance
    checkboxes on `/checkout` (PDF §4) — the **"I agree to the standard
    terms of purchase and B2B shifted tax criteria"** and the **DDU /
    "international rates cover freight only … import duties are the
    buyer's responsibility (Duty Unpaid)"** consents. The only checkbox
    on `/checkout` today is "Billing address same as shipping". When
    built, both must be server-validated and gate the Place Order /
    Request Shipping Quote button.
14. **Job Order email recipient is now route-driven (2026-07-08 — CLOSED).**
    Recipients are resolved per fulfillment route instead of the single
    `PRODUCTION_EMAIL` constant. New module `src/lib/fulfillment-routes.ts`
    defines `Route = "R1" | "R4" | "R5"`, `resolveRoute({material, deliveryId})`
    (a thin wrapper over the existing `resolveModule()` route resolver:
    hemptexNl→R1, interflagNl→R4, china→R5), and a per-route `ROUTE_CONFIG`
    record carrying `label` (reuses the exact old module label strings, so
    nothing user-visible changed), `recipientEnvKey`, `outputType`, `attachXml`,
    and route-specific `notes`. `routeRecipient()` reads the route's env key and
    falls back to the optional `PRODUCTION_EMAIL`. **The hardcoded
    `okapokafernado@gmail.com` catch-all was REMOVED (2026-07-08 owner request)**
    — the real production-company addresses are being attached via the route env
    vars. `routeRecipient()` now returns `string | null`; when nothing is
    configured for a route, `sendJobOrderEmail()` logs and SKIPS the send rather
    than emailing a stale inbox. **Owner action: set the three route env vars
    (below) before go-live**, or paid orders on that route will not email.
    - **R1 Hemptex NL** → `HEMPTEX_NL_EMAIL`, PDF Job Order, note: 140GSM hemp
      material constraint (unchanged).
    - **R4 CiCLO NL Express / Intervlag** → `INTERVLAG_ORDER_EMAIL`, PDF Job
      Order **plus the Intervlag order XML attached as `Intervlag-<ref>.xml`
      (`application/xml`)**. The webhook now builds the XML per line FIRST (still
      upserting `intervlag_orders.xml_content` as the audit trail), then threads
      the built XML strings into `sendJobOrderEmail(reference, customs, customer,
      xmlAttachments)`. The route config gates the attachment: only R4 attaches,
      R1/R5 ignore any passed XML. The client invoice PDF is unchanged.
    - **R5 CiCLO China** → `CICLO_CN_EMAIL`, PDF Job Order, note: single-sided
      mirror print. (No margin/cost-price logic — that was R3, out of scope.)
    Fallback semantics preserved: an unresolved selection routes to R5 (China /
    default) so a dispatch is never skipped. `productionRouteLabel()` was removed
    and the Job Order now resolves the route via `resolveRouteForItem()` →
    `resolveRoute()` off the cart's `selections.material.id` +
    `selections.delivery.id`. Best-effort email semantics unchanged: a failed
    Job Order email logs but never blocks the paid update or the Intervlag DB
    upsert. R2 (Hemptex India) and R3 (Fahnen Gaertner) remain OUT of scope.
    **Intervlag XML quantity fix (2026-07-08):** `buildIntervlagXml()`'s
    `<quantity_production_items>` (4B field #2 = TOTAL PIECES) was previously
    computed as `sum + 1` per item (i.e. the count of `<item>` blocks). It now
    sums each item's new `quantity` field. `IntervlagOrderItem` gained a required
    `quantity`; the webhook + `/api/quote` callers pass
    `selections.pricing.quantity ?? item.quantity`.
    **Company name now threaded from the order (2026-07-08):** the XML
    `<companyname>` and the Job Order Ship-To "Company" row were hardcoded
    `undefined`/`null` in the webhook even though checkout stores
    `stripe_orders.company_name` for business orders. `fulfilOrder` /
    `markInvoicePaid` now select `company_name` and pass it through
    `dispatchCustomLines` → `dispatchCustomToIntervlag` (into the XML address +
    the `intervlag_orders.customer_company` audit column) and into
    `sendJobOrderEmail`'s customer. Data-source audit conclusion: all
    order-specific fields on the PDF + XML now derive from the customer's order
    (contact/address/email/phone from the Stripe session, SKU/qty/finishing/
    design from the cart line, company from the order row). The remaining
    constants are legitimately NON-customer data: the Better Flags sender
    identity in the PDF footer/masthead, `packagingType=NEUTRAL` and
    `brandtag=yes` (both spec 4B defaults), and `shippingTerms=DDU`. NOTE the one
    structural limitation: Stripe returns a single-line street, so
    `<streetname>` carries the full "street + number" and `<housenumber>` is left
    empty (no data lost — it's all in `<streetname>`).
    **Job Order Ship-To now comes from checkout (2026-06-22).** The
    "Shipping & Contact Info" block on the Job Order (email + PDF) was a
    hardcoded `SHIP_TO` constant (Production Partner / Better Flags /
    Dokkum, NL / +31 85 … / niek@betterflags.eu). It now renders the
    **shopper's** checkout shipping + contact info. `sendJobOrderEmail`
    gained a 3rd arg `customer?: JobOrderCustomer` ({name, company,
    address, phone, email}); `buildShipTo()` maps it onto the existing
    `shipTo` shape and falls back to the `SHIP_TO` placeholder only when
    neither name nor address is known. `job-order-pdf.ts` now drops empty
    Ship-To rows (no more rows of "—" for the uncollected Company / a
    missing phone). Callers: **dev fallback** (`/api/checkout`) passes the
    `/checkout` form fields directly (no phone collected there);
    **webhook** resolves the address in priority order session
    `collected_information.shipping_details` → the attached Stripe
    **Customer's** `shipping` (the real source under Decision #2, since
    `shipping_address_collection` is OFF and the address is pre-filled on
    the Customer) → `customer_details` billing fallback. NOTE: the
    pre-existing **customer invoice** `shipTo` in the webhook
    (line ~213) still reads only `collected_information ?? customer_details`
    and does NOT yet consult the Customer object — a latent gap to align
    if invoice ship-to ever shows the billing address instead of shipping.
    **Black band spec (2026-06-17):** Beach Flag + CiCLO® material +
    Feather model now emits "Black band" in the Job Order finishing line
    (email + PDF). Logic is `requiresBlackBand()` in `src/lib/job-order.ts`,
    appended inside `finishingDescription()`. Detection: material id/name
    `ciclo`, model name contains `feather` or SKU `-FE-`, and a beach signal
    (SKU `BEACH…` / flagName / flagSlug). Extend the predicate if other
    shape/material combos gain band requirements.
    **SKU now always rendered (2026-06-17):** Job Order lines showed "—"
    when the cart item lacked a stored `catalogSku`. `lineSku()` in
    `src/lib/job-order.ts` now falls back to deriving it from model+size
    (`toShape`/`toSize` → `buildCatalogSku`, Beach family) so the email/PDF
    SKU column populates even for older/partial cart entries.
15. **Hemptex routing expansion not implemented.** Owner mentioned
    (during the Job Order PR) that Hemptex should offer two routes:
    NL (4 weeks) and Portugal (2 months, MOQ 100 pieces). Current
    code locks Hemptex to a single 3-week NL path with no Step 3
    routing UI. Tracked for a separate skill — the rate matrix is
    PDF-derived and Portugal would need its own price table column.
16. **`pricing-modules.ts` not yet audited against the source PDF** —
    spot checks during the skill-writing pass found the prices,
    dimensions, accessory list, and hardware-addon registry all align
    with the PDF, but a line-by-line audit hasn't run. Open spots:
    Hemptex Qty 100 column (PDF text-extracted as truncated; code
    assumes Qty 100 = Qty 50), Hemptex stitch fee, China hardware
    prices (€22.95 / €8.50 — not quoted in the PDF I could read).
    Audit checklist at
    [`skills/pricingModulesAudit.md`](skills/pricingModulesAudit.md).
17. **Beach Flag feature copy edited directly in Supabase (2026-06-19).**
    `custom_flags.details_html` for **Beach Flags** (`slug: beach-flags`)
    was changed from "Capture Attention, Naturally." to
    `<p><strong>We make flags that are better.</strong></p><p>Two materials.
    One mission: zero plastic pollution in the flag industry.</p>`. This
    renders in the `section_product-feature` block of
    `custom-flags/[slug]/page.tsx` (heading/body split by
    `parseDetails()` in `shop.ts`). **Caveat:** `details_html` is normally
    synced from Webflow — the next `npm run sync` will overwrite this unless
    the Beach Flags item's details rich-text is also updated in the Webflow
    CMS. To make it permanent, edit it in Webflow too.
    **Two-Materials grid (2026-06-19):** inside the `product-feature-details`
    column, between the feature copy and the "Product Features:" list, a 2-up
    CiCLO®/Hemptex® card grid ("The Two Materials") renders, gated to
    `flag.slug === "beach-flags"`. Content is the `MATERIALS` const in
    `custom-flags/[slug]/page.tsx`; images are
    `public/images/material-{ciclo,hemptex}.png`; styles are the
    `.materials_block` / `.materials_grid` / `.material_*` rules in
    `globals.css` (1 col under 768px). Current type: section label
    `.overline` 1.5rem; `.material_title` 1rem/600; `.material_desc`
    0.875rem; images have **no** border-radius (square corners). This is
    hardcoded (not DB/Webflow), so re-syncs don't affect it. Adds to the
    beach-flag-only-logic-on-a-shared-route pattern noted in §9.
    **Comparison table (2026-06-19):** on Beach Flags, the DB-driven
    "Product Features:" list is **hidden in the UI** and replaced by a
    hardcoded Hemptex®-vs-CiCLO® comparison table ("Comparison Table").
    The `product_features_html` DB row is left intact — only the render is
    gated: `flag.slug === "beach-flags"` shows the table, else the normal
    feature list. Data is the `COMPARISON` const in
    `custom-flags/[slug]/page.tsx`; styles are `.comparison_*` in
    `globals.css` (horizontally scrollable under narrow widths).
18. **"Order costs" fee — IMPLEMENTED (owner-confirmed 2026-07-01).** A **flat
    €25.00 (`ORDER_FEE_CENTS = 2500`, EUR) "Order costs" fee** — a fixed
    order-handling / setup charge covering the labour of kicking off production
    (print setup, admin, Intervlag coordination). Owner rationale: *"Starting the
    order and putting everybody to work costs money."* Resolved decisions:
    - **Cardinality:** **once per order** — NOT per custom line / flag / design /
      quantity. Two custom configurations in one cart = still one €25.
    - **Trigger:** applies whenever the cart has **≥1 custom flag** (`hasCustom`).
      RTB-only orders pay nothing; mixed RTB+custom carts incur it exactly once.
    - **Display:** its own **"Order costs €25.00"** line, shown **excl. VAT** like
      every other line (VAT is added on top). Never baked silently into another
      number.
    - **Level:** **order-level** — added at the cart/checkout aggregation, never
      pushed into a custom line's per-unit `unitPrice` or a configurator line's
      `totals` (those stay strictly per-line). The single-flag configurator modal
      (`QuoteWidget`) does NOT show it.
    - **VAT:** added to the ex-VAT base (`totalCents`) **before** `resolveTax`, so
      VAT is charged on the fee and it flows into `grandTotalCents`.

    **Constant:** `ORDER_FEE_EUR` / `ORDER_FEE_CENTS` in
    `src/lib/pricing-modules.ts`. **Persistence:** a pseudo-line
    `{ kind: "order_fee", amountCents, currency }` pushed into `itemSnapshot`
    (only when `hasCustom`), alongside `vat_meta` / `checkout_meta` / `ship_to`.
    Product-row renderers filter to `kind === "rtb" | "custom"`, so the new kind
    is ignored there (incl. `job-order.ts` → Intervlag XML — the fee is NOT a
    production line); it only surfaces where the order breakdown is rendered.
    Also stamped on the PaymentIntent metadata as `order_fee_cents`.

    **Files touched:**
    - `src/lib/pricing-modules.ts` — added `ORDER_FEE_EUR` / `ORDER_FEE_CENTS`.
    - `src/app/api/checkout/route.ts` — `order_fee` snapshot kind; adds the fee to
      `totalCents` after the custom loop / before shipping+VAT; pushes the
      pseudo-line; adds `order_fee_cents` metadata. Dev-fallback covered (shared
      `grandTotalCents`).
    - `src/app/checkout/page.tsx` — display-only: `totals.orderFee` (when custom)
      feeds subtotal→total, the VAT base, and the 1% donation; renders an "Order
      costs" summary row. The fee is NOT sent to the server (server adds it
      authoritatively from `hasCustom`).
    - `src/lib/customer-invoice.ts` — reads the fee from the `order_fee`
      pseudo-line, splits it out of `itemsSubtotal`, passes `orderFee` through;
      skips the fee in `buildInvoiceLines`.
    - `src/lib/email-templates.ts` + `src/lib/customer-invoice-pdf.ts` — render an
      "Order costs" summary row (HTML + PDF) so the breakdown sums to the total.
    - `src/lib/quotation.ts` — adds an "Order costs" itemised line (B2B
      quotation/invoice PDF) from the `order_fee` pseudo-line, keeping lines ↔
      `amount_total_cents` consistent.

    **Not changed (deliberate):** the cart drawer (`Cart.tsx`) shows only a
    line-item **Subtotal** (no shipping/VAT/grand total), so no fee row is added
    there. `/api/checkout/request-quote` (Cart Interceptor manual-quote flow)
    locks `amount_total_cents = 0` until the business prices shipping offline —
    out of scope for the pay-now/invoice money path, left untouched.
19. **Customer invoice email/PDF "excl. VAT" label vs VAT-inclusive Total —
    pre-existing mismatch (noted 2026-07-01, NOT fixed).** The customer invoice
    email + PDF (`src/lib/email-templates.ts` / `src/lib/customer-invoice-pdf.ts`,
    fed by `src/lib/customer-invoice.ts`) label the totals block "excl. VAT", but
    the `Total` row actually renders `grandTotalCents`, which is **VAT-inclusive**.
    Surfaced while wiring the Order costs fee (item 18); the fee change did NOT
    introduce it and stays internally consistent within the existing math
    (Items subtotal + Order costs + Shipping = the shown Total). Fix is either
    correcting the label or subtracting VAT from the shown Total — deferred
    pending owner confirmation of which they want.

---

## 11. End-to-end flows at a glance

### RTB happy path

```
/product/[slug]           (server-rendered from Supabase)
    └─ ProductBuyForm     (client) → addRtbItem → openCart
Cart drawer
    └─ "Continue to Checkout" → router.push("/checkout")
/checkout                 (client, reads useCart)
    └─ embedded Payment Element → POST /api/checkout
       ├─ Re-prices SKUs from Supabase + computes VAT
       ├─ INSERT stripe_orders (status=pending, incl. ship_to + B2B/VAT)
       └─ stripe.paymentIntents.create → returns { clientSecret }
Payment Element (on page) → stripe.confirmPayment(return_url=/order/success)
    └─ success → /order/success?payment_intent=…&redirect_status=succeeded
       ├─ Stripe.retrieve PaymentIntent (display only; NO status flip)
       └─ ClearCartOnMount wipes localStorage
Webhook (parallel, authoritative)
    └─ payment_intent.succeeded → fulfilOrder (synthetic session from DB row)
       → UPDATE stripe_orders → paid → sendCustomerInvoiceEmail (receipt)
       → + Job Order / Intervlag for custom lines
```

### Custom flag happy path

```
/custom-flags/[slug]      (server-rendered from Supabase)
    ├─ Configurator       (client) → wires select/highlight/gallery
    └─ QuoteWidget        (client) → reads data-fc-* clicks
        ├─ "Next Step" → modal (order summary + optional file)
        └─ "Add to Cart"
            ├─ If file: POST /api/upload-design → {url, name}
            └─ addCustomItem({selections, totals, unitPrice, design})
Cart drawer → /checkout → /api/checkout (RTB + custom mixed allowed)
       └─ metadata.has_custom = "1"
Stripe Checkout (hosted) → success
Webhook
    └─ checkout.session.completed (has_custom=1)
       ├─ sendCustomerInvoiceEmail → customer invoice (every order)
       ├─ sendJobOrderEmail → production Job Order (custom only)
       └─ for each custom line:
           ├─ buildSkuParts + formatSku
           ├─ buildIntervlagXml
           └─ INSERT intervlag_orders (status=paid)
```

---

## 12. Where to look first when something breaks

| Symptom                                  | Start here                                          |
| ---------------------------------------- | --------------------------------------------------- |
| Empty product/custom flag lists          | `isSupabaseConfigured()` warning in server logs     |
| Pay-now doesn't redirect to Stripe / no session URL | `src/app/api/checkout/route.ts` `checkout.sessions.create` + `STRIPE_SECRET_KEY` (hosted Checkout, 2026-07-02 — no publishable key involved) |
| Google Pay / Apple Pay button missing on the Stripe page | NOT a code/dashboard bug (both Enabled; wallets ride under `card`). Browser wallet eligibility: in test mode Google's wallet needs a **real** card (a saved `4242` only powers autofill, never the button); Apple Pay needs Safari on an Apple device with a Wallet card. Button renders above the "Or" divider. Sanity-check at docs.stripe.com/testing/wallets. See 2026-07-02 wallet-findings changelog entry |
| Webhook signature errors                 | `STRIPE_WEBHOOK_SECRET` mismatch / wrong endpoint   |
| Order stays "pending" after payment      | Webhook delivery (Stripe dashboard) + success-page backstop in `src/app/order/success/page.tsx:31` |
| Wrong total on Stripe checkout for custom | `unitPrice` math in `QuoteWidget.handleAddToCart`   |
| Intervlag XML missing fields             | `buildIntervlagXml` + Stripe address shape in webhook |
| Webflow CSS classes missing              | `public/css/better-flags.webflow.css` not loaded    |
| Every route 404s in dev                  | Stale `.next` — usually a prior `next build` (prod artifacts: `BUILD_ID`, `prerender-manifest`) fighting `next dev`. Stop the dev server, delete `.next`, `npm run dev`. Don't run `next build` against the same `.next` you `next dev` from. |
| Stale catalog                            | Re-run `npm run sync`                               |
| Job Order email not arriving (local)     | **Restart the dev server first** — `.env.local` AND the `job-order*.ts` modules load at startup, so edits after a `npm run dev` can leave a stale/half-reloaded route. Then confirm `SENDGRID_API_KEY` is loaded and the order has ≥1 custom line (RTB-only sends none). Transport itself is verified working (HTTP 202). Locally the email fires from the `/api/checkout` dev fallback, not the webhook, because `STRIPE_SECRET_KEY` is empty. |
| Job Order email "Processed" in SendGrid but never received | **Deliverability, not code** (see §13). DMARC on `betterflags.eu` is `p=reject`, but SendGrid domain auth is incomplete (`em.betterflags.eu` CNAME missing) and SPF lacks `include:sendgrid.net`, so mail fails alignment and receivers drop it. Fix in SendGrid → Sender Authentication, then add the CNAMEs + SPF include. The From mailbox `contact@betterflags.eu` is also on SendGrid's bounce suppression list (the site's real inbox is `Niek@betterflags.eu`). SendGrid free trial ends **2026-06-20**. |
| Job Order line SKU shows "—"             | Item had no stored `catalogSku`. Now derived at build time by `lineSku()` in `src/lib/job-order.ts` from model+size; only "—" when shape/size are unresolvable. |
| Customer invoice email not arriving       | Sent by `sendCustomerInvoiceEmail()` (`src/lib/customer-invoice.ts`) from the webhook (prod) / `/api/checkout` dev fallback. Needs a customer email on the order + `SENDGRID_API_KEY` loaded at startup (restart dev server after `.env.local` edits). Same SendGrid deliverability caveats as the Job Order (DMARC/SPF). |
| Customer invoice logo / thumbnails broken | **HTML email header logo is now a hosted public PNG** (2026-06-22) — `EMAIL_LOGO_URL` in `src/lib/customer-invoice.ts` points at Supabase public storage (`design-uploads/email-assets/bf-logo-white.png`), decoupled from `NEXT_PUBLIC_SITE_URL`, so it renders in Gmail/Outlook/Apple Mail and in localhost sends. (A hosted URL is the ONLY reliable email-image method: Gmail strips base64 data URIs; CID inline is unreliable in webmail.) To replace the logo, re-upload (upsert) that PNG path — the URL stays stable. The per-line 64×64 product thumbnails are STILL **absolute** `${siteUrl}`/Supabase URLs — broken thumbnail render = `NEXT_PUBLIC_SITE_URL` unset/localhost or asset not publicly reachable. |
| Customer invoice PDF logo OK but thumbnails missing | **PDF attachment** (`customer-invoice-pdf.ts`): the header logo is base64-embedded so it always renders. Per-line thumbnails are fetched from their absolute `imageUrl` at render time (PNG/JPEG, 5s timeout) — an unreachable/localhost URL just leaves the white tile blank, never breaks the PDF. Same `NEXT_PUBLIC_SITE_URL` fix as the HTML email. |

---

_2026-07-13 (Pay-by-invoice email now uses the rich receipt template — BEHAVIOUR
CHANGE) — Choosing **"Pay by invoice — due in 14 days"** at checkout previously
sent a plain minimal email via `sendInvoiceEmail()` (`invoice-issue.ts`). It now
sends the **same branded email as the paid-order receipt** (`renderCustomerInvoice`
— logo, per-line thumbnails/SKUs, purple Order Summary panel), adapted for an
unpaid invoice. Files:
- `src/lib/email-templates.ts` — new optional `invoicePayment?: { invoiceNumber;
  amountDue; dueDateLabel; payLink?; iban } | null` on `CustomerInvoiceInput`.
  When set, `renderCustomerInvoice` renders a **"Payment due" callout** (amount
  due, "payable by … (14 days)", accent **Pay online** button when `payLink` set,
  IBAN + "quoting invoice INV-…") after the purple panel, and the **subject**
  becomes `Your Better Flags invoice {INV} — due {date}` (unchanged
  `Your Better Flags order — {ref}` when absent). Purely additive — paid receipt
  identical when the field is null.
- `src/lib/customer-invoice.ts` — `sendCustomerInvoiceEmail` accepts + threads
  `invoicePayment`. **`buildInvoiceLines` hardened**: now whitelists only `rtb`/
  `custom` lines (was: skip `order_fee` only), so the full `invoiceItems` snapshot
  — which carries the `ship_to` pseudo-line the Moneybird PDF's TO block needs —
  can feed BOTH the HTML line list and the PDF without rendering pseudo-lines as
  bogus rows. Money math unchanged.
- `src/app/api/checkout/route.ts` — pay-by-invoice branch now calls
  `sendCustomerInvoiceEmail(...)` instead of `sendInvoiceEmail(...)`, passing the
  snapshot, `totalCents: grandTotalCents`, a built `shipTo` string, the in-scope
  shipping/zone/weight values (all computed before the branch — no new math),
  `invoice: { number, paymentState: { kind: "due", … } }` (same Moneybird PDF
  attached in due state as before), and the new `invoicePayment`. Wrapped in
  try/catch (best-effort send). `sendInvoiceEmail` import removed here.
- **`invoice-issue.ts` / `sendInvoiceEmail` left intact** — still used by the
  Stripe webhook (`stripe/webhook/route.ts`) and quote-accept
  (`quote/[ref]/accept/route.ts`). Pre-existing "excl. VAT" label mismatch (§19)
  left as-is. `tsc --noEmit` clean._

---

_2026-07-13 (Cart design attachment now shows a real image thumbnail — UI ONLY)
— In the cart drawer + checkout Order Summary panel, an uploaded design file used
to render as `📎 {name}`; it now shows a **real `<img>` thumbnail** for image
formats and an extension badge for the rest. Data flow (confirmed): on Add to
Cart, `QuoteWidget.tsx` POSTs the file to `/api/upload-design` → uploaded to the
**public `design-uploads` Supabase Storage bucket** → returns `{ url, name }`,
which is what the cart line persists as `design` (plain serializable object with a
real public URL) in localStorage `bf-cart-v1` (`src/lib/cart.ts`). Because a
fetchable URL already survives into the cart, **no plumbing/serialization change
was needed**. Change is isolated to `src/components/CartLineItems.tsx`: replaced
the inline paperclip link with a `<DesignAttachment>` component (+ `fileExtension`
helper and an `IMAGE_EXTENSIONS` set = PNG/JPG/JPEG). Image types → 36×36 `<img>`
(`objectFit: cover`, `borderRadius: 6`, bordered white box, matching the
`AccessoriesList` thumbnail); PDF/AI/EPS → uppercase extension badge in the same
box. File name still renders as a link to `design.url` (ellipsis + `title`).
"Is image" is keyed off the filename extension (cart line carries no MIME type).
Respects the existing dark/light `rowTheme`. Bucket visibility unchanged (already
public via the upload route). `tsc --noEmit` clean._

---

_2026-07-13 (Design-upload file preview in the Order Summary modal — UI ONLY) —
The custom-flags "Order Summary" modal's **"Upload Your Design (optional)"**
dropzone now shows a **preview of the selected file** so the user can confirm
what they attached. In `src/app/custom-flags/[slug]/QuoteWidget.tsx`:
- New `designPreviewUrl` state + a `useEffect` keyed on `designFile` that
  `URL.createObjectURL`s **image MIME types only** and revokes it on cleanup
  (file change/unmount) — no object-URL leaks. A memoized `designExtension`
  drives the badge label.
- Preview row (below the dropzone, shown when `designFile` is set): **file name**
  (truncated, `title` tooltip; color `#111` — fixed from an unreadable white
  `#fff` that was only visible when highlighted) + a **50×50 thumbnail** — a live `<img>` for
  PNG/JPG/JPEG, or a white badge with the extension text (e.g. "PDF") for
  PDF/AI/EPS which can't be inlined. Styling mirrors the accessory
  `accessories-image-selected` thumbnail (50×50, white bg, `borderRadius: 6`,
  `objectFit: contain`; brand purple `#5757db` badge text).
- The upload label reads **"Change file"** once a file is present (re-select
  replaces + swaps preview, old URL revoked); a circular "×" button clears
  `designFile`.
- **Unchanged:** the upload handler, the accepted-format list
  (`.pdf,.ai,.eps,.png,.jpg,.jpeg`), and all checkout/upload logic — this is
  additive preview UI on top of existing state. `tsc --noEmit` clean._

---

_2026-07-13 (Fee label renamed "Order costs" → "Custom costs" — DISPLAY ONLY) —
The customer-visible flat-fee label is now **"Custom costs"** (was "Order
costs") everywhere it appears: the checkout summary row
(`src/app/checkout/page.tsx`), the PayMongo/Stripe line item
(`src/app/api/checkout/route.ts`), the customer invoice PDF
(`src/lib/customer-invoice-pdf.ts`), the HTML email
(`src/lib/email-templates.ts`), and the B2B quotation/invoice line description
(`src/lib/quotation.ts`). **No code identifiers changed** — `orderFee`,
`ORDER_FEE_CENTS`, `totals.orderFee`, the `order_fee` pseudo-line kind, and the
`order_fee_cents` PaymentIntent metadata all keep their names. Related doc
comments were updated to say "Custom costs". `tsc --noEmit` clean. Older entries
below still say "Order costs" — that's the historical label, unchanged._

---

_2026-07-10 (Full pricing audit — all 3 custom products vs. spec sheets — NO
CODE CHANGES) — Owner asked us to confirm the live configurator matches the
official pricing docs. We ran an automated cell-by-cell diff of each spec md
against its price module, then simulated the exact per-piece price the customer
would see for every (material × route × size × qty) combination and cross-checked
the live pages. **Result: every price, size, SKU, weight, and accessory matches
the spec exactly — zero discrepancies; no corrections needed.**
- **Mast Flags** — `skills/mast.md` vs `src/lib/mast-pricing.ts`: 4 routes, all
  tiers/sizes/weights/SKUs match. All 3 spec files (`mast.md`, `mast-flags.md`,
  `mastflag.md`) carry identical tables.
- **Beach Flags** — `skills/beach.md` vs `src/lib/pricing-modules.ts`: 3 modules
  × 2 shapes × 3 sizes × 6 tiers (108 cells), plus SKUs, flag dimensions (incl.
  the China-vs-NL feather/square differences), and all 11 Module-4 accessories —
  all match. Live accessory cards render the correct Module-4 prices.
- **Vertical Banners** — `skills/banner.md` vs `src/lib/vertical-pricing.ts`:
  3 modules (6/7/8) × 2 sizes × 6 tiers, SKUs, and China weights all match.
- **Flagged for a future owner decision (NOT a bug, pre-existing):** Beach Flags
  Base Configuration hardware uses one fixed NL price set (Frame €24.95 / Full
  Set €38.95) for all routes, whereas the source PDF's `HARDWARE_ADDONS` defines
  distinct China pricing (Frame €22.95 + Bag €8.50, multi-select). This is the
  already-documented deferred gap (§10.7 + the 2026-06-22 changelog); `beach.md`
  itself has no hardware table, so it's not a `beach.md` mismatch._

---

_2026-07-10 (Rect-flag Size step now route-gated — BUGFIX) — **Selecting a
production/delivery route now hides the sizes that route can't fulfil.** Symptom
reported: picking the Mast Flags India route (`hemptex-overseas`) + a size such
as 20×30/30×45/60×90/200×300 showed no price and left the quantity tiers
unclickable — because that overseas Hemptex route is priced for only **100×150 &
150×225** (`skills/mast.md` §4). The Size step (`page.tsx`) still rendered all 6
mast sizes unconditionally, so an unsupported size yielded `tierPrice → null`
(disabled, price "—"). Fix is generic + data-driven, no slug logic:
- **`src/lib/rect-flags.ts`** — new `RectConfig.sizesFor(route): string[]`
  accessor (backed by `Object.keys(MAST_SKUS[route])` / `VERTICAL_SKUS[route]`,
  which already encode exactly the sizes each route carries).
- **`Configurator.tsx`** — new `syncSizes(route)` (mirrors the existing
  `syncFinishing()` gate): hides `.spec-option` cards whose `data-fc-id` isn't in
  `rect.sizesFor(route)` and deselects a now-invalid size. Runs inside
  `syncPrices()` **before** the price computation so an invalidated size falls
  back to "—" instead of stranding an unpriced selection. Every size stays shown
  until a route resolves.
Matches `skills/mast.md` exactly: routes 1–3 (CiCLO NL/China, Hemptex NL) carry
all 6 sizes; route 4 (Hemptex India) carries only 100×150 & 150×225. Vertical
Banner routes all carry both sizes → nothing hidden. `tsc`/eslint clean; dev
server compiled the island; live page still renders all 6 size cards server-side
(JS hides the unsupported ones after route selection)._

---

_2026-07-10 (Mast Flags Hemptex "Option B" route relabeled Portugal → India —
OWNER DECISION) — The 4th Mast Flags production route (`hemptex-overseas`,
`src/lib/mast-pricing.ts` `MAST_ROUTE_META`) is now labeled **"6–8 Weeks · India
Production (MOQ 100)"** (`leadLabel: "6–8 weeks"`, `leadDays: 56`), NOT Portugal.
Background: `skills/mast.md` is self-contradictory — its price table titles this
route **"Hemptex® India (6–8 weeks)"** (SKU prefix `HEM-IN`) while its
configurator-flow text said **"Portugal (2 months, MOQ 100)"**. The code
previously used the Portugal label; **the owner chose India** (matches the price
table + the `HEM-IN` = Hemptex-India SKU family, so it's now internally
consistent). **Do NOT flip this back to Portugal** based on the configurator-flow
line in `mast.md`. Display-only change (label/leadLabel/leadDays); no prices,
sizes, weights, SKUs, tiers, route id, or `deliveryId` touched. `tsc`/eslint
clean; verified on the live page (4th delivery card reads India, 0 "Portugal"
strings). Unrelated `PT` country data in `shipping-zones.ts` / `eu-vat-rates.ts`
left as-is._

---

_2026-07-08 (Route-aware custom-flag production fulfillment — SHIPPED) —
**Paid custom orders now route to the correct production partner automatically,
each with the right output format and recipient, replacing the single shared
inbox.** Full detail in §10 #14 (CLOSED); summary of this session's changes:
- **New `src/lib/fulfillment-routes.ts`** — `Route = "R1" | "R4" | "R5"`,
  `resolveRoute({material, deliveryId})` (thin wrapper over `resolveModule()`:
  hemptexNl→R1, interflagNl→R4, china→R5), `ROUTE_CONFIG` (label, recipientEnvKey,
  outputType, attachXml, route-specific notes), and `routeRecipient()`.
- **Route-driven recipient** — `job-order.ts` resolves the TO address per route
  via `resolveRouteForItem()` → `resolveRoute()` off the cart's
  `selections.material.id` + `selections.delivery.id`. `productionRouteLabel()`
  removed (labels now come from the route config, byte-identical).
- **Hardcoded `okapokafernado@gmail.com` fallback REMOVED (owner request)** —
  `routeRecipient()` returns `string | null`; each route reads its own env key
  (`HEMPTEX_NL_EMAIL` / `INTERVLAG_ORDER_EMAIL` / `CICLO_CN_EMAIL`) falling back
  only to the optional `PRODUCTION_EMAIL`. If nothing is configured for a route,
  `sendJobOrderEmail()` LOGS and SKIPS — never emails a stale inbox. **Owner
  action to go live: set the three route env vars** (see env-vars section).
- **R4 XML now emailed** — the Intervlag order XML is attached to the production
  email as `Intervlag-<ref>.xml` (`application/xml`). The webhook
  (`dispatchCustomLines`) builds the XML per line FIRST — still upserting
  `intervlag_orders.xml_content` as the audit trail — then threads the built XML
  strings into `sendJobOrderEmail(reference, customs, customer, xmlAttachments)`.
  Only R4 attaches; R1/R5 keep just the Job Order PDF.
- **Bug fix — XML total pieces** — `buildIntervlagXml()`'s
  `<quantity_production_items>` was `sum + 1` (count of `<item>` blocks); now sums
  each item's new `quantity`. `IntervlagOrderItem` gained a required `quantity`;
  webhook + `/api/quote` callers pass `selections.pricing.quantity ?? quantity`.
- **Bug fix — company name dropped** — the XML `<companyname>` and Job Order
  Ship-To "Company" were hardcoded `undefined`/`null` despite checkout storing
  `stripe_orders.company_name`. `fulfilOrder` / `markInvoicePaid` now select and
  thread it through the dispatch chain (into the XML address, the
  `intervlag_orders.customer_company` audit column, and the Job Order email).
- **Route-specific notes** — R5 gets a single-sided mirror-print note; R1 keeps
  its Hemptex material-constraint note. No margin/cost-price logic (that was R3).
- **Data-source audit** — confirmed every order-specific field on the PDF + XML
  now derives from the customer's order. Remaining constants are legitimately
  NON-customer data (Better Flags sender identity in the PDF footer/masthead, and
  the spec-4B defaults `packagingType=NEUTRAL` / `brandtag=yes` / `shippingTerms=
  DDU`). Known structural limitation: Stripe returns a single-line street, so
  `<streetname>` carries "street + number" and `<housenumber>` is left empty (no
  data lost). Verified end-to-end: a live sample R4 email (cover + PDF + XML
  attachment) delivered via SendGrid (real message id returned).
- Scope guard: R2 (Hemptex India) and R3 (Fahnen Gaertner) intentionally NOT
  built. Configurator UI, Drive, CRM, and any live API push untouched.
- Files: new `src/lib/fulfillment-routes.ts`; edited `src/lib/job-order.ts`,
  `src/lib/intervlag-xml.ts`, `src/lib/email-templates.ts`,
  `src/app/api/stripe/webhook/route.ts`, `src/app/api/quote/route.ts`; docs
  `handoff.md` (§10 #14 + env-vars) and `skills/jobOrderEmail.md`. `tsc --noEmit`
  clean; ESLint clean on all touched files._

---

_2026-07-06 (Two locally-authored Resource articles + a `sort_priority` pin
column) — Mirrored two live Webflow articles into the app's DB-backed Resources
CMS, self-hosting their hero images so they don't depend on the Webflow CDN:
- **`better-flags---ciclo-flags-article-water-pollution`** — "The Myth of the
  Recycled Flag: Why 'Green' Polyester is Still Grey", hero
  `/images/resource-pollution.webp`, real date `2025-11-03`, `5 min read`.
- **`why-we-source-our-hemp-at-the-foot-of-the-himalayas`** — hero
  `/images/resource-hemp-himalayas.jpeg`, real date `2026-04-30`, `2 min read`
  (computed from the ~265-word body — no reliable read-time on the page).
Both rows: `category_id` NULL (no matching category — the sibling articles are
all filed under "Press", which would mislabel these), `webflow_id` set to a
`local-*` sentinel so a future real `npm run sync` won't collide, and
`contents_html` stored **verbatim** (innerHTML only, no `w-richtext` wrapper, to
match existing rows). The verbatim body repeats the title/date/intro inside the
article, so those show twice on the rendered page (page chrome + body) — owner
chose to keep it 1:1 with the live page.
- **Caveat for future article copies:** the live Webflow hemp page has a stale
  template binding — its visible header shows the *water-pollution* title/date
  above the hemp body (shared Webflow element id). Do NOT trust that header block;
  read the article's own `<title>` / og:title / JSON-LD `headline` +
  `datePublished` / meta description instead.
- **New pin lever:** `resources.sort_priority` (integer, nullable — migration
  `supabase/migrations/0006_resources_sort_priority.sql`, applied to
  `psjhorqfducctgsfhmbg` via MCP). `listResources()` (`src/lib/shop.ts`) now
  `.order("sort_priority", desc, nullsFirst:false)` **then**
  `.order("published_at", desc, …)`, so a pin floats an article to the top
  without faking its date. `src/lib/supabase/types.ts` regenerated to include the
  column. The water-pollution article is pinned `sort_priority = 100` (owner
  wants it #1); hemp is unpinned, so it sits #2 by its 2026-04-30 date. NULL =
  unpinned = pure date order. No changes to `src/app/resources/*` — the existing
  render already handles the new rows.
- Process note: the delegated `next-supabase-paymongo-developer` agent refused the
  pin-column step when it arrived as a coordinator relay (read as no-authority +
  contradicting the "no migration / don't touch shop.ts" constraints from its
  original brief); the change was owner-authorized via a direct prompt choice and
  applied from the main session instead._

---

_2026-07-03 (`.env` vs `.env.local` documented — NO code/config change) —
Owner added the LIVE Stripe key (`rk_live_…`) + dashboard webhook secret to
`.env`, and asked to "use the `.env` instead of the local env". Clarified the
intent as **test locally / live on deploy** (owner confirmed), so **nothing was
changed** — the two files were already arranged for that. Documented the
precedence trap in §2 "Environment variables": Next.js loads `.env.local` in
every environment except `test` and it OVERRIDES `.env` (incl. production), so
the live `.env` values only take effect when `.env.local` is absent from the
deployed build. Both files are gitignored. `.env.local` uniquely holds the
SendGrid + email + admin keys — must be carried over if `.env` ever becomes the
sole source on a host. No switch to live mode locally (standing decision:
test-mode locally)._

---

_2026-07-02 (dev-ken branch reconciliation — rebase onto remote, docs now
tracked; NO app-code changes beyond a conflict resolution) — Local `dev-ken`
and `origin/dev-ken` had diverged: the remote had `f05c067` ("custom-flags:
reorder collection grid + Step 5 Finishing, add docs", committed 2026-07-01
from another clone — it also **added `CLAUDE.md`, `handoff.md`, and `skills/`
to git**), while local had the 7/2 "update" commit (the hosted-Checkout
revert + related work below). Resolved with `git pull --rebase`:
- **One conflict**, `src/app/custom-flags/page.tsx` — resolved keeping the
  newer 2026-07-01 grid order (Construction Banner in the fourth
  `CUSTOM_FLAG_ORDER` slot, Car Flags dropped to the default tail).
- The rebased commit (`4ccd554`, pushed `f05c067..4ccd554`) **deduplicated**
  the `Configurator.tsx` / `QuoteWidget.tsx` / `rect-flags.ts` hunks — both
  sides had committed identical changes, so they now live only in `f05c067`.
  Net branch content is unchanged; nothing was lost.
- **Docs are now tracked on the branch** (via `f05c067`, not pushed from this
  machine). Owner policy on this machine: the newer local `handoff.md` (with
  the 7/2 entries) / `CLAUDE.md` / `skills/` stay **uncommitted**; `.mcp.json`
  stays untracked and off the remote.
- Gotcha: `git status` can show `skills/*` + `CLAUDE.md` as modified with an
  **empty diff** — a pure LF/CRLF artifact (`core.autocrlf=true` checkout vs
  LF files on disk). `git restore skills/ CLAUDE.md` clears it losslessly._

---

_2026-07-02 (Stripe test-mode session — wallet findings, verified test
payment, decisions; NO code changes in this entry) — Follow-on work after the
hosted-Checkout revert below, same day:
- **Test-mode confirmed, no production key ever present.** Owner asked to
  "revert from production to test" — audit of `.env` + `.env.local` + code
  showed there was never an `sk_live`/`pk_live` anywhere; `.env.local` already
  held `sk_test_…`. The "Online payment isn't configured yet" message was the
  (now-unmounted) embedded Payment Element missing
  `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, NOT a live/test problem — resolved by
  the hosted-Checkout revert (next entry), which needs no publishable key.
- **End-to-end test payment verified on the hosted page.** Custom cart
  (Vertical Banner ×25 + accessory) charged correctly: goods €3,896.75 +
  Order costs €25.00 (exactly once per order — see §18) + VAT 21% €823.57.
  Stripe *displays* the EUR charge in ₱ (PHP) because the Stripe test account
  is Philippines-based — underlying amounts are exact EUR integer cents;
  small ₱ differences are FX display rounding. The "Order costs · Qty 1" line
  on Stripe is intentional: hosted Checkout requires every charged cent to
  live in a visible line item, and it mirrors the site's own Order Summary
  row. Do NOT try to hide it.
- **Apple Pay / Google Pay — already supported in code, nothing to add.**
  Wallets ride under the `card` payment_method_type
  (`CUSTOM_ORDER_PAYMENT_METHODS` in `src/app/api/checkout/route.ts`); both
  are Enabled in the dashboard payment-method configuration (the account has
  TWO configs — "Your account" `pmc_1SpOSz…` is the one the app uses; the
  "Webflow Ecommerce account" config is legacy, ignore it). Philippines
  merchant accounts ARE supported (Google Pay works worldwide except India).
  The G-Pay button still doesn't render locally because of a **test-mode
  wallet rule**: Google's wallet must contain a **REAL card** before test
  cards display — a saved `4242` card makes Chrome *autofill* work but never
  makes the wallet report "payable", so Stripe's eligibility check fails and
  the button (which renders ABOVE the "Or" divider, not in the method list)
  stays hidden. Unlock: add a real card at pay.google.com (test mode never
  charges it) or test on Android Chrome with a real card in Google Wallet.
  Sanity page: https://docs.stripe.com/testing/wallets — if G Pay renders
  there, it renders on checkout. Chrome prerequisites already verified this
  session: signed-in profile, "Save and fill payment methods" +
  "Allow sites to check if you have payment methods saved" toggles, card
  saved.
- **Decision: do NOT switch to live mode to see the wallet button.** Live
  mode would charge real money (fees non-refundable), the `4242` card stops
  working, and the local `stripe listen` webhook secret wouldn't receive live
  events (orders would pay but never fulfil). A real card in the Google
  wallet under test mode proves everything live would prove, for free.
- **Decision: publishable key stays out.** Re-adding it (embedded Element)
  would not fix wallets locally — the Element additionally requires HTTPS +
  a registered payment-method domain, both impossible on `http://localhost`.
  Hosted Checkout on `checkout.stripe.com` is the best wallet surface.
- **Also confirmed this session:** the Order-costs fee is implemented per
  §18 and was never "increased" — it is €25 (`ORDER_FEE_EUR = 25`); the
  separate €25.95 figure in Open follow-ups is the unresolved Zone-3 1–2 kg
  shipping rate (`shipping-rates.ts` still has €23.95), a different number._

---

_2026-07-02 (Reverted embedded Payment Element → hosted Stripe Checkout
Session, redirect) — The owner is testing with only a test secret key
(`sk_test_…`) and does not want a publishable key, but the embedded Payment
Element required `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in the browser (and
showed "Online payment isn't configured yet" without it). `/api/checkout`
pay-now now creates a `stripe.checkout.sessions.create({ mode: "payment" })`
and returns the hosted `session.url`; `/checkout` redirects the browser there
on submit ("Continue to payment"), so card entry happens on Stripe's page and
nothing sensitive ships to the client. Order total is charged as itemised
line items (RTB, custom, €25 order fee, VAT line) plus a shipping_option so
the Stripe-charged total equals `amount_total_cents` to the cent; the
delivery address is pre-filled onto a Stripe Customer so the webhook can
build the Job Order / Intervlag dispatch. Metadata is written to both
`session.metadata` and `payment_intent_data.metadata`; `stripe_session_id`
is stored on the pending row. Pay-by-invoice and the Stripe-less dev fallback
are unchanged. The webhook needed no changes — `checkout.session.completed`
(+ async/expired variants) still drives fulfilment, with the compare-and-set
+ Intervlag upsert guarding against duplicate events.
`StripePaymentBox.tsx` is left in the tree but is no longer imported/mounted
(the only remaining reference to the publishable key + `@stripe/stripe-js`).
`tsc --noEmit` + eslint clean. Only `STRIPE_SECRET_KEY`,
`STRIPE_WEBHOOK_SECRET`, and `NEXT_PUBLIC_SITE_URL` are required; **no
publishable key**. Known pre-existing race (unchanged, verified present in
the original hosted era too): `/order/success` can flip a paid order to
`paid` before the webhook and skip fulfilment emails — if a custom order is
paid with no Job Order email, narrow the success-page flip so it doesn't
bypass `fulfilOrder`._

---

_2026-07-01 (Order costs fee — €25 per custom order) — **A flat €25.00 "Order
costs" fee is now added once per order whenever the cart contains ≥1 custom
flag** (RTB-only orders pay nothing; mixed carts pay it once). It is an
order-level handling/setup charge — NOT per flag/line/quantity — shown as its
own **"Order costs €25.00"** line, **excl. VAT** (VAT is charged on top).
- **`src/lib/pricing-modules.ts`** — new `ORDER_FEE_EUR` / `ORDER_FEE_CENTS`
  (2500) constants.
- **`src/app/api/checkout/route.ts`** — authoritative money path: when
  `hasCustom`, adds `ORDER_FEE_CENTS` to `totalCents` **after** the custom-items
  loop and **before** shipping + VAT, so VAT is charged on the fee and it flows
  into `grandTotalCents`. Pushes a pseudo-line `{ kind: "order_fee", amountCents,
  currency }` into `itemSnapshot` (new `ItemSnapshot` arm) and stamps
  `order_fee_cents` on the PaymentIntent metadata. Dev-fallback covered (shared
  `grandTotalCents`). The client never sends the fee — the server derives it from
  `hasCustom`.
- **`src/app/checkout/page.tsx`** — display-only: `totals.orderFee` (when custom)
  feeds the subtotal→total, the VAT base, and the 1% donation line, then renders
  an "Order costs" summary row, so the shown total equals the charged amount.
- **`src/lib/customer-invoice.ts` / `email-templates.ts` /
  `customer-invoice-pdf.ts` / `quotation.ts`** — read the fee from the
  `order_fee` pseudo-line, split it out of the items subtotal, and render an
  "Order costs" line in the HTML email, PDF receipt, and B2B quotation/invoice
  PDF so every breakdown sums to the stated total.
- **Deliberately untouched:** the single-flag configurator modal (`QuoteWidget`)
  — the fee would misleadingly appear per-flag; the cart drawer (`Cart.tsx`) —
  shows only a line-item subtotal, no grand total; `job-order.ts` → Intervlag XML
  — `isCustomItem` filters to `kind === "custom"`, so the fee never becomes a
  production line. See open-item #18 for the full spec._

---

_2026-07-01 (Rect flags always render the Accessories step) — **The "Add
Accessories" step now always appears for rectangular flags (Mast Flags,
Vertical Banner), even with no DB-linked accessories.** Previously the rect
branch gated the step on `flag.accessories.length > 0`, so Vertical Banner —
which has no rows in `custom_flag_accessory_options` yet — skipped the step
entirely.
- **`src/app/custom-flags/[slug]/page.tsx`** — the rect branch renders the
  `data-step="accessories"` / `data-step-title="Add Accessories"` accordion
  wrapper unconditionally. When `flag.accessories` is non-empty it maps the DB
  rows through `AccessoryCard`; when empty it shows a **temporary** muted
  placeholder (`text-block-5` + `opacity: 0.6`) reading **"Accessories for this
  flag are coming soon."**, marked temporary in a code comment. The placeholder
  is auto-replaced by real cards once accessories are linked — no code change
  needed. Beach-flag branch untouched (still skips the step when empty via
  `all.length === 0`)._

---

_2026-07-09 (Performance, motion & form-UX optimization — 5 phases, no
transaction-logic changes) — **A pure optimization + UX pass. Server payment
logic (`/api/checkout`, `/api/stripe/webhook`) was deliberately NOT touched.**_

- **Fonts / render-blocking head (`src/app/layout.tsx`,
  `public/css/better-flags.webflow.css`, `public/fonts/`, `scripts/convert-fonts.ts`)**
  — Removed the render-blocking `WebFont.load` JS loader (was pulling all 18
  Montserrat weights + Inter + Manrope `beforeInteractive`). Now: the primary
  `Spacegrotesk` is **self-hosted woff2** (converted from the local `.ttf` with
  `ttf2woff2`, ~62% smaller; the Webflow-CDN `.ttf` is kept as a fallback `src`
  in each `@font-face`, all with `font-display: swap`). `Manrope` + `Montserrat`
  load via one non-blocking Google Fonts **CSS2** `<link>` (`display=swap`);
  **Inter dropped** (verified unused). `SpaceGrotesk-Regular.woff2` is preloaded.
  Family names stayed literal → zero CSS churn. Swiper/jQuery/webflow.js
  untouched. See §3 "Global UI shell → Fonts".
- **Images (`next.config.ts`, hero `<img>`s)** — `next.config.ts` `images` now
  sets `formats:["image/avif","image/webp"]`, `deviceSizes`/`imageSizes`, and
  `minimumCacheTTL: 2678400`, so `next/image` serves modern formats at
  request-time. LCP heroes migrated to `next/image` with `priority` + `quality={90}`:
  homepage hero (`fill`), product `.buy_img-banner`. The custom-flag hero is a
  **Configurator-swapped CSS background** (gallery clicks rewrite
  `background-image` — see §6 configurator), so it was left as a background and
  given a high-priority `<link rel="preload" as="image">` instead of `next/image`.
  Remaining below-the-fold `<img>` in the three pages + `Footer.tsx` +
  `ready-to-buy` got `decoding="async"` alongside existing `loading="lazy"`.
  **NOT** a full 215-tag migration by design.
  - **In-place near-lossless recompression APPLIED (owner sign-off 2026-07-09):**
    `scripts/optimize-images.ts` (sharp) recompressed `public/images`
    **24 MB → 11 MB** in place — 36 files, same filenames + pixel dimensions.
    Settings: PNG → high-quality palette quantization (`quality:90, effort:10,
    compressionLevel:9`), JPEG → `mozjpeg quality:82`; files < 150 KB skipped and
    a result is only kept if it's smaller than the original. This benefits ALL
    the non-migrated raw `<img>` tags, not just the `next/image` heroes.
    Reversible: originals are in git (`git checkout -- public/images`). Re-run
    with `npx tsx scripts/optimize-images.ts`. (NB: a background agent twice
    reverted this pass unprompted and once mislabeled the revert as an "owner
    decision" — the owner's actual decision is to KEEP the recompression.)
- **Motion (`src/app/globals.css`, `src/components/WebflowInit.tsx`)** — Added a
  global `@media (prefers-reduced-motion: reduce)` reset that neutralizes our
  transitions/keyframes + Webflow IX2 for users who opt out. Hover + FAQ
  listeners now attach `{ passive: true }`; the counter animation is gated on
  reduced-motion (jumps to the final value instead of counting up).
- **Form UX — checkout (`src/app/checkout/page.tsx`, client-only)** — The submit
  button was a silently-disabled dead button when `canSubmit` was false. Now it
  stays clickable and renders a live **"To place your order:" outstanding-
  requirements checklist** above it (only unmet items; each clears as completed),
  and a submit attempt sets `showErrors` to highlight the specific missing
  required fields (email, shipping fullName/street/city/zip, business
  companyName) with an error border + inline helper text. Added a `touched` map
  so errors also surface on blur. `Field` gained an optional `error?` prop.
  Pricing/totals/payload shape unchanged.
- **Form UX — QuoteWidget (`src/app/custom-flags/[slug]/QuoteWidget.tsx`)** —
  Added `role="alert"` + `aria-live="polite"` to both `submitMessage` containers
  (screen-reader announce); verified the message clears on successful add-to-cart.
- **Light scaling (`src/app/api/upload-design/route.ts`)** — `ensureBucket` was
  calling `listBuckets()` on **every** upload; now guarded by a module-level
  `bucketEnsured` flag so the check runs at most once per server process.
  try/catch + upload/validation behavior unchanged.
- **Tooling** — new devDeps `ttf2woff2` + `sharp`; new one-off scripts
  `scripts/convert-fonts.ts` (output `public/fonts/*.woff2`) and
  `scripts/optimize-images.ts` (recompressed `public/images` in place). Both
  outputs are committed.
- **Verification** — `npx tsc --noEmit` clean; `npm run build` succeeds;
  `npm run lint` introduced **zero** new errors/warnings (the 37 pre-existing
  errors are all in the minified vendor `public/js/webflow.js` plus one
  long-standing `<a href="/">` in QuoteWidget)._

---

_2026-06-30 (Mast Flags — Step 5 Finishing size-gating, PDF Module 5) —
**Clips + Grommets are now hidden in the Finishing step below 100×150 cm; Rope &
Loop stays available for every size.** Owner rule: Rope & Loop = all sizes; Clips
and Grommets = 100×150 cm and above only. Gating is **data-driven**, no
slug-specific logic in the generic configurator.
- **`src/lib/rect-flags.ts`** — `RectFinishing` gained an optional `minSize?:
  string` (a value from `sizes`, e.g. `"100x150"`); `undefined` = available for
  all sizes. `MAST_FINISHING` sets `minSize: "100x150"` on `clips` + `grommets`
  (notes unchanged). Vertical's `finishing: []` is untouched.
- **`page.tsx`** — each Finishing `.config-options` now renders
  `data-fc-min-size={c.minSize ?? ""}`. Beach Flags' Base Configuration block
  and the empty-finishing fall-through are unchanged.
- **`Configurator.tsx`** — new `syncFinishing()` helper (effect scope), called at
  the top of the rect branch of `syncPrices()` (so it runs on mount + on every
  `.material-option`/`.bf-dopt`/`.spec-option` sync trigger). For each
  `.config-options[data-fc-type="configuration"]` with a non-empty
  `data-fc-min-size`: `sizeIdx = rect.sizes.indexOf(selectedSizeId)`,
  `minIdx = rect.sizes.indexOf(minSize)`; **gated out when `sizeIdx >= 0 &&
  sizeIdx < minIdx`** → `display:none`, else `display:""`. Before any size is
  picked (`sizeIdx < 0`) all three show. Ungated cards (no `minSize`, e.g. Rope &
  Loop) are skipped/always visible. No-op for finishing steps without min-size
  gates (Vertical renders none; Beach is non-rect → branch never entered).
- **Clearing a gated-out selection:** if the card being hidden is currently
  `.selected`, `syncFinishing()` removes `.selected` **and** dispatches a new
  window CustomEvent **`CONFIG_RESET_EVENT`** (`"bf:config-reset"`, exported from
  `Configurator.tsx`, mirrors the ACCESSORY_EVENT/FLAG_QTY_EVENT window-event
  idiom). `QuoteWidget.tsx` listens for it and calls `setConfiguration(null)`, so
  a stale finishing can never reach the cart / Intervlag finishing map. e.g.
  Grommets at `200x300` → switch to `30x45` ⇒ Grommets hidden, `.selected`
  cleared, and the QuoteWidget `configuration` reset. **No pricing/SKU/quantity
  logic changed.** `tsc --noEmit` clean; the only eslint hits on the touched
  files (an `<a href="/">` brand link + the pre-existing `flagSlug`
  exhaustive-deps warning) predate this change._

---

_2026-06-30 (B2C billing address restored on /checkout) — **The "Billing
address same as shipping" checkbox + Billing Address card were re-added to
`src/app/checkout/page.tsx`.** They had been dropped in the 2026-06-27 B2B/VAT
work, which replaced them with the business-only "Invoice address same as
delivery address" toggle. Now BOTH coexist, scoped so they never both show:
- **Non-business orders** → checkbox at the bottom of the Shipping Address card;
  unchecking reveals a Billing Address card (Full Name / Street / City /
  State / Zip / Country). Gated on `!isBusiness`.
- **Business orders** → unchanged; still use the "Invoice Address" flow under
  "Order as a business" (`isBusiness && !billingSameAsShipping`).
Both reuse the same `billing` / `billingSameAsShipping` state. The B2C billing
form is **UI-only** — `billingAddress` is still sent to `/api/checkout` ONLY for
business orders (`isBusiness && !billingSameAsShipping ? billing : null`); for
B2C, Stripe captures the real billing address on its payment step. `tsc
--noEmit` clean._

_2026-06-26 (VAT tax resolver — Phase 1 core of the Checkout & Payments spec) —
**Built THE tax resolver** ([`skills/invoiceprocessing_adnreceipt.md`](skills/invoiceprocessing_adnreceipt.md)
§B, spec §2), the single source of truth for VAT. **Pure function only — NOT yet
wired into checkout prices** (that step needs D9 confirmation + accountant
rate sign-off; nothing customer-facing changed).
- **`src/lib/eu-vat-rates.ts`** — EU-27 member list + standard VAT rate (bp),
  for EU OSS destination VAT. **Deliberately separate from `shipping-zones.ts`**:
  `ALLOWED_COUNTRIES` puts **GB/NO/CH in shipping Zone 2 but they are NON-EU** for
  VAT (GB post-Brexit) — using a zone for VAT would be legally wrong. Rates are a
  ≈2026 starting point, marked **TODO(accountant)** (rates change; reduced rates
  not modelled; OSS-threshold nuance flagged).
- **`src/lib/tax-resolver.ts`** — `resolveTax({isBusiness, buyerCountry,
  vatNumber, vatValidated, subtotalExclVatCents})` → `{vatRateBp, vatAmountCents,
  totalInclVatCents, note, reverseCharge, exported, outcome}`. Branches: outside
  EU → 0% export+DDU; EU business (≠NL) with **VIES-validated** VAT → 0% reverse
  charge (Art. 196); else destination VAT (B2C, NL business, or EU business w/o
  valid VAT). **Never reverse-charges without `vatValidated`** (spec §9). Prices
  are ex-VAT so VAT is added on top. Plus `vatLabelFromBp()`.
- **`scripts/test-tax-resolver.ts`** (throwaway, `tsx`) — 13 assertions, all
  green, incl. the critical **GB/CH non-EU → export** cases and **unvalidated VAT
  → no reverse charge**. `tsc --noEmit` clean.
- **VIES validation (step 1.4) — DONE (2026-06-26):** `src/lib/vies.ts`
  `validateEuVat()` / `parseVatNumber()` call the EU VIES REST API and return
  `{ valid, serviceAvailable, name?, address?, error }`. Never throws; every
  failure mode (network/timeout/member-state-down/malformed/non-EU) →
  `valid:false` so we can't accidentally reverse-charge (spec §9). Greece EL↔GR
  normalised; GB/CH correctly rejected as non-EU. `scripts/test-vies.ts` — 10
  offline assertions + a live smoke that confirmed a real NL number end-to-end.
- **Validate endpoint (step 1.5) — DONE (2026-06-26):**
  `src/app/api/vat/validate/route.ts` POST wraps `validateEuVat()` and returns
  `{ valid, serviceAvailable, countryCode, name, error }`. Validate-and-return
  only — `vat_validated` persistence is deferred to step 3.5 (B2B order columns)
  so the schema isn't touched out of order. Typechecked; not yet runtime-smoked
  (needs the dev server) but it's a thin wrapper over the proven 1.4 module.
- **NOT done (next):** `1.6` — wire `resolveTax()` into `/api/checkout` totals +
  the quote/invoice VAT lines. **GATED on D9 (RTB price basis) + accountant
  rate sign-off.** After that: the adaptive B2B checkout UI (Phase 2)._

_2026-06-27 (Payment Element migration + feature flags REMOVED — PDF §5/§2/§5
alignment) — **Two big alignment changes after owner review.**
**(1) Feature flags removed.** The `VAT_ENABLED` / `NEXT_PUBLIC_VAT_ENABLED` and
`PAY_BY_INVOICE_ENABLED` / `NEXT_PUBLIC_PAY_BY_INVOICE_ENABLED` gates were MY
addition, not in the spec — removed. VAT (spec §2) and pay-by-invoice (spec §5)
are now **live behaviour**, applied directly. ⚠️ The rate VALUES in
`eu-vat-rates.ts` must be kept correct (spec §2 — "if wrong, invoices are legally
wrong"); that's data accuracy, not a toggle.
**(2) Hosted Checkout → embedded Stripe Payment Element** (spec §5; supersedes
`stripe_integration.md` decision #3). Reuses the SAME `STRIPE_SECRET_KEY` +
`STRIPE_WEBHOOK_SECRET` — only the UI mode changed.
- **`/api/checkout`**: the pay-now path now creates a **PaymentIntent**
  (`automatic_payment_methods` for RTB; explicit method list minus SEPA for
  custom) and returns `clientSecret` instead of a Checkout Session URL. Persists
  a `ship_to` pseudo-line + customer columns so the webhook can fulfil from the
  DB (a PaymentIntent doesn't carry the address). Pay-by-invoice + Cart
  Interceptor still return a URL.
- **`src/app/checkout/StripePaymentBox.tsx`** (NEW): embedded Payment Element via
  **vanilla `@stripe/stripe-js`** (react-stripe-js@4 peer-conflicts with
  stripe-js@9). Deferred-intent flow: `elements.submit()` → create intent →
  `stripe.confirmPayment({return_url:/order/success})`. Page renders it for
  pay-now; the submit button remains for quote/invoice paths.
- **Webhook**: added `payment_intent.succeeded|processing|payment_failed`.
  `succeeded` builds a `syntheticSessionFromOrder(...)` from the DB row and reuses
  the existing `fulfilOrder` (no risky refactor). Guards against double-processing
  Payment-Link/invoiced orders (skips when `financial_status === "invoiced"` or no
  `metadata.reference`). Idempotency guard unchanged.
- **`/order/success`**: handles the Element return (`payment_intent` +
  `redirect_status`); does NOT flip the row (webhook owns fulfilment).
- **⚠️ NEW runtime config required:** `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_…`
  in `.env.local`. Hosted Checkout never needed it; the on-page Element does. Env
  currently has only the secret + webhook keys. The code builds without it; the
  Element just won't render until it's set.
- **Dead-code cleanup DONE:** removed the old Checkout-Session `lineItems`
  machinery from `route.ts` (the array + 3 pushes + a fake VAT line + the
  `summariseCustom` helper + `StripeLineItem` types + orphaned `cur`/`catalogSku`
  vars + the `vatLabelFromBp` import). The real itemisation lives in
  `itemSnapshot` (persisted to the DB) — unchanged.
- **Verified:** `tsc` + `eslint` clean; `npm run build` exit 0 (before AND after
  the cleanup). NOT yet run with a live test-mode payment (needs the publishable
  key + `stripe listen`)._

_2026-06-26 (Linked quote↔invoice numbers — spec §6 conformance FIX) —
**Bug found in review: the "linked numbers" requirement (Q-2041 → INV-2041) was
NOT implemented.** Quotes were numbered `2026-0007` (no `Q-` prefix) and the
accept route minted a fresh, unrelated `INV-YYYY-####`. Fixed:
- `request-quote/route.ts` — quote numbers now carry a **`Q-` prefix**
  (`Q-2026-0007`).
- `quote/[ref]/accept/route.ts` — on accept, the invoice number is now derived
  from the quote's number via `toInvoiceNumber()` (`Q-2026-0007 → INV-2026-0007`),
  reading the quote core off the `quote_meta` pseudo-line. Falls back to a fresh
  number only if the quote has none. So the quote and its invoice now share one
  core, differing only by prefix + status — exactly the spec's model. Direct
  pay-by-invoice-at-checkout (no prior quote) still gets a fresh number.
  `tsc`/`eslint` clean._

_2026-06-26 (Phase 6 — verification) — **Everything that can be checked without
interactive Stripe is run and green.** Automated: `test-tax-resolver` (13, full
spec §2 matrix incl. GB/CH→export), `test-vies` (offline + live NL confirm),
`test-receipt-render` (tracking conditional), `render-sample-docs` (quote +
invoice due/paid/reverse-charge/export — all eye-checked, correct faces / VAT
breakdown / notes). **`npm run build` compiles clean.** Dev-server smoke:
`/checkout` 200, `/api/vat/validate` correct, accept route 404 on missing order,
`/order/invoiced` 200. The INTERACTIVE half (real test-mode card/iDEAL/
Payment-Link payments + webhook delivery via `stripe listen`) is written up as a
step-by-step runbook in [`skills/invoiceprocessing_adnreceipt.md`](skills/invoiceprocessing_adnreceipt.md)
Phase 6 — it needs a human in Stripe test mode with the four flags on. NOTE:
the verification scripts (`scripts/test-*.ts`, `render-sample-docs.ts`) + their
`tmp-docs/` output are throwaway dev aids, not committed test infra._

_2026-06-26 (Phase 5 — receipt extensions, FLAG-GATED) —
- **5.2 Tracking link:** `renderCustomerInvoice` (the receipt email) gained
  `trackingUrl`/`trackingCarrier` → a "Track shipment" CTA block that renders
  ONLY when a tracking URL is present (nothing captures tracking yet, so it
  stays hidden). Verified via `scripts/test-receipt-render.ts`.
- **5.1/5.3 Business invoice PDF on the receipt:** `sendCustomerInvoiceEmail()`
  gained an optional `invoice: { number, paymentState }` arg — when set it
  attaches the **Moneybird invoice PDF** (in that state) instead of the purple
  receipt PDF. The webhook `fulfilOrder()` now, **gated on `VAT_ENABLED`**, for a
  business order assigns a provisional INV number (if unset), stamps it paid, and
  passes a `paid`-state invoice so the attached PDF reads PAID (spec §7). B2C and
  flag-off behaviour unchanged.
- **B2B/VAT columns promoted:** the pay-now order inserts in `/api/checkout`
  (pre-insert + dev fallback) now write `is_business`/`company_name`/`vat_*`/
  `billing_address`/`payment_method`/`terms_accepted_at` columns (0005), so the
  webhook reads `is_business` directly instead of digging through pseudo-lines.
- **Numbering centralised:** `nextProvisionalInvoiceNumber()` in
  `invoice-issue.ts` (counts issued invoices/year) replaces the three inline
  counters in the checkout/accept/webhook paths — one place for D3 to fix, no
  cross-path collisions. `tsc`/`eslint` clean._

_2026-06-26 (Phase 4 finished — quote-accept 4.3 + paid-later webhook 4.4) —
- **4.3 — Accept quote → invoice:** `POST /api/quote/[ref]/accept` converts a
  priced quote into an `invoiced` order (status+financial_status `invoiced`,
  `due_at`+14d, provisional `INV-YYYY-####`, Stripe Payment Link) and emails the
  invoice PDF via the shared `sendInvoiceEmail()`. Idempotent (a second accept,
  or an already-invoiced order, just returns the confirmation). New
  `AcceptInvoiceButton` renders on `/quote/[ref]` beside Pay Now when `isQuoted`.
- **4.4 — Paid-later → PAID re-issue:** the invoice's Payment-Link URL carries
  `?client_reference_id=<ref>` so the resulting `checkout.session.completed`
  matches the order. The webhook now branches: if the order's `financial_status
  === "invoiced"`, `markInvoicePaid()` runs (idempotent compare-and-set →
  `paid`+`paid_at`+`financial_status=paid`), **re-issues the invoice PDF marked
  PAID** (spec §7), and dispatches any custom lines. The custom Job-Order +
  Intervlag dispatch was extracted from `fulfilOrder()` into a shared
  `dispatchCustomLines()` (no behaviour change to the pay-now path; idempotent
  Intervlag upsert preserved).
- **Verified:** `tsc`/`eslint` clean; dev-server smoke — accept route 404 on a
  missing order, `/order/invoiced` 200, `/checkout` 200. NOT yet exercised with a
  real Stripe payment (Phase 6 / test mode). Numbering still provisional (D3);
  `invoice_pdf_url` still not persisted (PDF emailed, not uploaded)._

_2026-06-26 (Pay-by-invoice — Phase 4, FLAG-GATED + migration 0005 APPLIED) —
**Migration `0005` was APPLIED to PROD** (`psjhorqfducctgsfhmbg`) — the B2B/VAT/
invoice columns now exist on `stripe_orders`, so new code writes them directly.
**Pay-by-invoice checkout path** built behind `PAY_BY_INVOICE_ENABLED` +
`NEXT_PUBLIC_PAY_BY_INVOICE_ENABLED` (both OFF; separate from the VAT flags):
- **`src/app/checkout/page.tsx`:** business orders get a "Pay now / Pay by
  invoice — due in 14 days" choice; `payByInvoice` is sent in the payload; submit
  copy/colour adapt.
- **`src/app/api/checkout/route.ts`:** when `payByInvoice && isBusiness && terms`,
  a new branch creates an **`invoiced`** order (real columns: `financial_status`,
  `due_at`=+14d, `invoice_number`, `is_business`, `vat_*`, `billing_address`,
  `terms_accepted_at`), creates a durable **Stripe Payment Link** (inline Price →
  paymentLinks.create, metadata.reference), issues + emails the invoice, and
  returns `/order/invoiced`. SKIPS the pay-now session entirely.
- **`src/lib/invoice-issue.ts`:** `sendInvoiceEmail()` (renders the `due`-state
  invoice PDF via `buildInvoicePdf` + emails it with the PDF attached, payment
  link + IBAN in the body), `dueDatePlus14()`, `BETTER_FLAGS_IBAN`. Shared with
  the future quote-accept flow (4.3).
- **`src/app/order/invoiced/page.tsx`:** confirmation screen (clears cart).
- **Provisional `INV-YYYY-####`** numbering (per-year counter) until D3 settles
  gapless legality. `invoice_pdf_url` not stored yet (PDF emailed, not uploaded).
- **NOT done:** 4.3 (customer accept quote→invoice) and the 4.4 webhook
  (Payment-Link payment of an invoiced order → `paid`/`paid_at` → re-issue PDF
  marked PAID). `tsc`/`eslint` clean; not yet Stripe-test-mode verified._

_2026-06-26 (VAT on invoice PDF + B2B schema — steps 3.3 & 3.5) —
- **3.3 — Real VAT on the quote/invoice document** (`quotation-pdf.ts` +
  `quotation.ts`): the renderer gained an optional `vat` breakdown; `quotation.ts`
  reads the server-persisted **`vat_meta`** pseudo-line and sets each line's VAT
  label to the charged rate + emits a **Subtotal (excl. VAT) / VAT (xx,xx%) /
  Total** block, with the reverse-charge / export note under the total. Orders
  with NO `vat_meta` (request-quote orders, or VAT disabled) render exactly as
  before (`0,00%`, ex-VAT total). The grand total already came from
  `amount_total_cents` (incl-VAT when VAT is on). Verified via
  `scripts/render-sample-docs.ts`: NL 21% invoice shows €574,50 + €120,65 =
  €695,15, single page, AMOUNT DUE matches.
- **3.5 — B2B/VAT/invoice schema** (`supabase/migrations/0005_b2b_vat_invoice_columns.sql`):
  additive nullable columns on `stripe_orders` (is_business, company_name,
  vat_number, vat_validated, vat_rate_bp, vat_amount_cents, billing_address,
  payment_method, financial_status, terms_accepted_at, invoice_number, due_at,
  paid_at, invoice_pdf_url). **No new accounting tables** (scope boundary).
  `src/lib/supabase/types.ts` updated to match. `tsc`/`eslint` clean.
  **⚠️ Migration NOT applied to the DB yet** — apply before code writes these
  columns (deploy ordering, same as 0004). The checkout route keeps writing the
  interim `vat_meta`/`checkout_meta` pseudo-lines, which work regardless of
  whether the migration has run, so nothing breaks pre-apply._

_2026-06-26 (Adaptive B2B checkout — Phase 2, FLAG-GATED) — **The "Order as a
business" checkout is built** (spec §1–§4), all behind the same VAT flag so it's
dormant until enabled.
- **`src/app/checkout/page.tsx`:** "Order as a business" toggle with progressive
  disclosure; Company name + VAT/tax number (validates via `/api/vat/validate`
  on blur, with an inline `VatStatusNote`); invoice-address fold-out ("same as
  delivery", default on, appears once a company name is entered — reuses the
  existing `billing*` state); a required "I agree to payment terms" checkbox (+ a
  DDU acknowledgement for rest-of-world) that gates submit; and a **VAT-aware
  Order Summary** (flag-gated on `NEXT_PUBLIC_VAT_ENABLED`) that imports the SAME
  `resolveTax` the server charges with — so the shown VAT can't diverge. Flag off
  ⇒ "excl. VAT" exactly as before.
- **`src/app/api/checkout/route.ts`:** reads the B2B fields + `termsAcceptedAt`;
  **re-validates the VAT number against VIES server-side** (the client's
  `vatValidated` is never trusted — a forged flag can't unlock 0% reverse charge,
  spec §9); feeds isBusiness + invoice country + server-confirmed validation into
  `resolveTax`; persists a `checkout_meta` pseudo-line (interim — promotes to
  columns in 3.5).
- **Two env flags must flip together:** server `VAT_ENABLED` + client
  `NEXT_PUBLIC_VAT_ENABLED`. Keep BOTH off until the accountant signs off rates.
- **Verified:** `tsc` + `eslint` clean; dev-server smoke — `/checkout` → 200,
  `/api/vat/validate` returns valid (real NL number → "EARTHFLAG"), non-EU
  (NOT_EU), and 400 on missing input._

_2026-06-26 (VAT wired into checkout — step 1.6, FLAG-GATED OFF) — **`resolveTax()`
is now wired into `/api/checkout/route.ts`**, behind a `VAT_ENABLED` env flag that
**defaults OFF → the checkout is byte-identical to today** (flag off ⇒ `vat=null`,
`grandTotalCents===totalCents`, no VAT line; only 3 additive `vat_*` Stripe
metadata keys appear, no charge impact). When ON: server computes VAT from the
**delivery country** via the resolver (B2C only — the B2B toggle/VAT-number are
Phase 2), adds a transparent **`VAT (xx,xx%)` Stripe line item**, records a
**`vat_meta` pseudo-line** in `items` (same pattern as `quote_meta`/`ship_to`;
promotes to columns in 3.5), stamps `vat_cents`/`vat_rate_bp`/`vat_outcome` in
session metadata, and both order inserts use the **grand total**.
- **D9 resolved in-code:** ALL prices (custom + RTB) are stored **ex-VAT**
  (`checkout/route.ts` RTB `unitAmount` is a pass-through of `sku.price_value`;
  no VAT math anywhere), so VAT is added on top.
- **⚠️ Do NOT set `VAT_ENABLED=true` until** (a) the accountant signs off the
  rates in `src/lib/eu-vat-rates.ts`, AND (b) the checkout page shows VAT to the
  customer (step 2.3) — otherwise the displayed ex-VAT total wouldn't match the
  charged incl-VAT total. `tsc --noEmit` clean; not yet Stripe-test-mode verified
  (step 6.2)._

---

_2026-06-26 (Quote = Invoice, one renderer — Phase 3 of the Checkout & Payments
spec) — **First implementation slice of [`skills/invoiceprocessing_adnreceipt.md`](skills/invoiceprocessing_adnreceipt.md):
the quote and the invoice are now ONE document renderer with two faces** (spec
§6/§7). Deliberately scoped to the zero-legal-risk piece — **no VAT, no payments,
no schema, no checkout-UI changes** (those remain blocked on owner decisions
D1/D3/D9). Changes:
- **`src/lib/quotation-pdf.ts`** — added `DocType = "quote" | "invoice"` and a
  `PaymentState` union (`proposal` | `due` | `paid`), both **optional** on
  `QuotationInput` (defaults `quote`/`proposal`, so existing quote rendering is
  byte-unchanged). Invoice face: title `INVOICE`, meta `DOCUMENT=Invoice`, a
  `DUE DATE` meta column (only when `due`), and a payment-status block after the
  grand total — **PAID** (green, "EUR 0,00 due") or **AMOUNT DUE** (amber, due
  date + pay link + IBAN). The empty PAYMENT DETAILS box is suppressed on
  invoices (the status block supersedes it; otherwise it overflowed to page 2).
- **`src/lib/quotation.ts`** — `buildInvoiceInput()` / `buildInvoicePdf(order,
  {invoiceNumber?, paymentState?})` reuse `buildQuotationInput()` (identical
  lines/prices), plus `toInvoiceNumber()` (`Q-2041`→`INV-2041`, **display-only**;
  D3 numbering legality still owner/accountant's call). `buildQuotationPdf()`
  unchanged.
- **NOT touched / NOT done:** VAT lines still render `0,00%` — real VAT waits for
  the tax resolver (D9); no fabrication. The acceptance flow, status transitions,
  numbering sequence, and attaching the invoice PDF to business receipts are
  later phases.
- **Verify:** `scripts/render-sample-docs.ts` (throwaway) writes a quote + a
  due-invoice + a paid-invoice to `tmp-docs/` — confirmed visually (same design,
  correct faces, single page each). `tsc --noEmit` clean._

---

_2026-06-26 (Customer invoice UI polish) — **Refined the customer order-
confirmation invoice (HTML email + PDF attachment), keeping the purple Order
Summary panel concept but removing the "AI-made" tells.** Three changes applied
identically to `src/lib/email-templates.ts#renderCustomerInvoice()` and
`src/lib/customer-invoice-pdf.ts#renderCustomerInvoicePdf()`: **(1)** the white
receipt **"torn-ticket" zig-zag bottom edge was briefly removed then restored at
owner's request** — it's an intentional brand motif mirroring the `/checkout`
purple panel's `clip-path` (on-site geometry: `ZIGZAG_TEETH = 22`,
`ZIGZAG_DEPTH = 10`, in `checkout/page.tsx` + `QuoteWidget.tsx`). On restore:
**PDF** draws white teeth biting up into the purple via `drawSvgPath`, matched to
the site exactly (22 teeth, 10px depth). **Email** keeps `border-radius:14px 14px
0 0` + a gradient zig-zag strip — but its CSS recipe
(`linear-gradient(45deg/315deg, #fff 50%, transparent 50%)`) only tiles
**gap-free when the cell is SQUARE** (width == depth). A first attempt at `20px×
10px` (to mimic the site's wide/shallow teeth) left a ~10px flat blank beside
every tooth — looked broken — so the email settled on **`10px×10px` square cells:
dense teeth (~58 across the panel) packed edge-to-edge, no gaps**. So email teeth
are intentionally finer than the site/PDF; matching the site's wide teeth in pure
email CSS isn't possible without reintroducing the gaps. Email still degrades to a
flat purple strip in Outlook (strips `background-image`). **(2)** The three
near-identical muddy
lavender tints on the purple (`#cfccf5` / `#d6d4f3` / `#e7e3e3`) were
**consolidated into one brighter, more legible tint** — email `ON_PURPLE`
`#dcdbf8`, PDF `LAVENDER` `rgb(0.863,0.859,0.973)` (the `LAVENDER_2` /
`LABEL_WHITE` PDF constants were deleted). **(3)** the awkward `1% donation to
planet earth "€X"` line was **reworded** to `We donate 1% of every order — €X —
to the planet.` in both. No data/flow/schema changes — pure presentation;
`tsc --noEmit` clean. Owner asked to skip the brand-kit pass and just polish the
current design; success page was intentionally left untouched._

---

_2026-06-25 (Stripe async payments — Phase 1) — **Webhook made async-safe so
EU bank methods can't ship a custom flag before funds clear.** Plan:
`skills/stripe_integration.md` (decisions locked). This is the CODE half; the
Stripe Dashboard half (enable iDEAL/Bancontact/Apple+Google Pay/Link/Klarna/SEPA
+ register the Apple Pay domain) is owner action and NOT done here.
- **`/api/checkout/route.ts` — currency forced to EUR.** All line items, the
  shipping option, and the session are now hard-coded to EUR (`const currency =
  "EUR"` / `lineCurrency = "eur"`); per-row `skus.price_currency` and cart
  `item.currency` are ignored. Reasons: the store sells in EUR, Stripe requires
  every line item in a session to share one currency (a mixed-currency cart
  would have failed), and EU methods (iDEAL/Bancontact/SEPA) only surface on an
  EUR session.
- **Stripe "Adaptive Pricing" — ON at the account level, NOT controlled by our
  code.** During testing the hosted Checkout showed TWO currencies (EUR + the
  shopper's local currency). That is Stripe **Adaptive Pricing** — an
  account-level Dashboard feature (default ON) that displays/charges the buyer
  in their local currency and converts to EUR at Stripe's FX rate; we still
  settle in EUR. Our code forces the *session* to EUR but does NOT set
  `adaptive_pricing`, so Stripe applies its account default. To make checkout
  strictly EUR-only: toggle it off at
  https://dashboard.stripe.com/settings/adaptive-pricing (`/test/` for test
  mode), OR add `adaptive_pricing: { enabled: false }` to the
  `stripe.checkout.sessions.create(...)` call (per-session, survives Dashboard
  changes). Currently left at the account default (NOT pinned in code) — owner
  to decide.
- **`/api/checkout/route.ts`** — custom (production-dispatch) carts now pass an
  explicit `payment_method_types: ["card","ideal","bancontact","klarna","link"]`
  (constant `CUSTOM_ORDER_PAYMENT_METHODS`) that **omits SEPA** (Decision #6 —
  SEPA settles over days / can charge back). Pure-RTB carts still omit
  `payment_method_types` (automatic/dashboard-controlled, SEPA allowed). Apple/
  Google Pay ride under `"card"`, so they remain available on custom orders.
- **`/api/stripe/webhook/route.ts`** — the `checkout.session.completed` body was
  extracted into `fulfilOrder(session, reference, request)`. `completed` now
  branches on `payment_status`: `paid`/`no_payment_required` → fulfil now;
  `unpaid` (delayed methods) → status `processing_payment`, no side effects.
  New `checkout.session.async_payment_succeeded` handler → `fulfilOrder()`.
  `fulfilOrder()` marks `paid` via an **atomic compare-and-set**
  (`.neq("status","paid").select()`) and bails before any email/dispatch if it
  didn't claim the row — so duplicate/double-triggered deliveries don't re-send.
  Intervlag dispatch changed `insert` → `upsert({onConflict:"reference",
  ignoreDuplicates:true})`.
- **Migration `0004_intervlag_reference_unique.sql`** — UNIQUE index on
  `intervlag_orders.reference` (needed by the upsert's `onConflict`).
  **✅ APPLIED to the live DB 2026-06-25** via the claude.ai Supabase MCP
  connector (pre-checked: 0 duplicate references; index verified present).
  Closes Known Gap §10.5.
- **New status `processing_payment`** (free-text, no migration).
- **Phase 2 — `/order/success` processing state — ✅ DONE (2026-06-25).** Async
  returns (`payment_status` unpaid) now render an amber "Payment processing"
  variant instead of a false "complete" confirmation; sync paid returns
  unchanged. See §6 "Success/cancel pages".
- **Stripe Dashboard webhook** must now subscribe to
  `checkout.session.async_payment_succeeded` (+ the already-handled
  `async_payment_failed`) in addition to `completed`/`expired`. **(owner action)**
- `tsc --noEmit` + `eslint` clean on all touched files. Not yet runtime-tested
  against Stripe test mode (Phase 3)._

_2026-06-24 (Quotation header re-match) — **Quotation PDF header restyled to
the `2026-0006.pdf` reference: banded "rainbow" + customer-name subtitle.**
Owner: the header's right-side decoration was rendering as broken concentric
corner quarter-rings (the old `ring()`/`drawSvgPath` arcs curved UP off the top
of the page). Replaced with the reference's actual design in
`src/lib/quotation-pdf.ts`:
- **Header now flush to the page top** (`headTop = PAGE_H`, no 40pt top margin),
  `headerH = 124`. Middle block recoloured `#1c1c1a` (`NEAR_BLACK`); purple
  badge block narrowed to `PAGE_W * 0.227`.
- **Right ~22% = three equal horizontal bands** — orange `#da4f30`
  (`BAND_ORANGE`), gold `#f1a501` (`BAND_GOLD`), indigo `#33367b`
  (`BAND_INDIGO`) — with a large translucent black "sun" disc (`drawCircle`,
  `opacity 0.16`, radius `headerH*0.42`) overlaid, left edge tangent to the band
  start (`PAGE_W*0.782`) so it never crosses the black block. The old
  `ARC_1/2/3` constants + `ring()`/mask path code were removed.
- **Customer name is back as the subtitle under "QUOTATION"**: `quotation.ts`
  `buildQuotationInput` now sets `subtitle: toName.toUpperCase()` (was `null`),
  and the renderer draws it in lighter lavender (`SUBTITLE`), `ellipsize()`d to
  keep clear of the band decoration. Title starts at `purpleW + 18`.
- Verified by rasterizing the rendered PDF (pdfjs) against `2026-0006.pdf` —
  bands, disc, subtitle, and flush-top header all match. `tsc --noEmit` +
  `eslint` clean on `quotation-pdf.ts` + `quotation.ts`. NOTE: this supersedes
  the "subtitle dropped (`subtitle: null`)" note in the redesign entry below._

_2026-06-24 (Quotation redesign) — **Quotation PDF re-aligned to the new
`concept_4` design; sequential quote number; no VAT / no due date.** Owner
supplied a refreshed quotation concept (`concept_4 Quotation Better Flags.pdf`,
saved in-repo at **`docs/design/quotation-concept_4.pdf`** as the canonical
reference). It is a FLAT, non-fillable PDF (no AcroForm fields, baked-in sample
data), so it can't be "filled" directly — instead the existing code renderer
(`src/lib/quotation-pdf.ts` + `quotation.ts`, already ~90% of this concept from
the old `2026-0006.pdf` reference) was updated to match it and keeps filling
dynamically from the order (variable line count, etc.). Changes:
- **Meta row dropped DUE DATE** → now `DOCUMENT · NUMBER · DATE` (3 cells,
  `mColW = CONTENT_W / 3`). `QuotationInput.dueDate` removed; the
  `DUE_DATE_OFFSET_DAYS` logic in `quotation.ts` deleted (owner: "no need for
  a due date").
- **NUMBER cell = sequential quote number** (`YYYY-NNNN`, e.g. `2026-0007`),
  replacing the raw order reference. `QuotationInput.reference` → `quoteNumber`.
  Generated in `/api/checkout/request-quote` by counting `awaiting_shipping_quote`
  orders created in the current year + 1 (low-volume offline flow, so a plain
  count — no DB sequence; count failure falls back to a timestamp suffix). The
  number is persisted as a `{ kind: "quote_meta", quoteNumber }` pseudo-line in
  `items` (same pattern as `ship_to`/`shipping_quote`) so a re-render is stable.
  `buildQuotationInput` resolves it as `order.quoteNumber` → `quote_meta` line →
  reference fallback. **Known limit:** the count is not race-safe (two
  simultaneous quote requests could collide); acceptable at current volume.
- **No VAT** (owner: "don't add the VAT") — VAT column stays `0,00%`, grand
  total = items subtotal. The concept's 21% sample + "X% VAT on … = …" line are
  NOT rendered.
- **COMMENTS + PAYMENT DETAILS left empty** (owner) — both `QUOTE_COMMENTS`
  and `QUOTE_PAYMENT_DETAILS` in `quotation.ts` are now `""`, so the two
  panels render as blank grey boxes (headings only). Header subtitle under
  "QUOTATION" dropped (`subtitle: null`) — the concept has none.
- **Long FROM/TO text no longer overflows the page.** In `quotation-pdf.ts`:
  the FROM/TO address+email body lines are now width-wrapped (`wrapOne` to the
  box inner width) so the box grows vertically instead of running off the
  right edge; and the bold customer NAME in the "TO" header is clamped via a
  new `ellipsize()` helper (binary-search truncate with a trailing "...") so a
  very long name truncates instead of bleeding off-page.
- **Unchanged**: the request-quote flow itself (business gets the
  `Quotation-<ref>.pdf`, customer gets a plain notice, settled offline), the
  FROM block + dark footer constants. Minor un-reconciled discrepancy carried
  over verbatim from the concept: FROM says `1507CC Zaandam` while the footer
  says `Amsterdam, NL 1507 CC` (owner didn't flag which is canonical).
- Verified by rendering a 2-line sample order to PDF — layout matches
  `concept_4`. `tsc --noEmit` + `eslint` clean on the 3 touched files
  (`quotation-pdf.ts`, `quotation.ts`, `request-quote/route.ts`)._

---

_2026-06-23 (Vertical Banners) — **Vertical Banners now code-driven (Modules
6/7/8); Mast + Vertical unified behind one "rect" engine.** The `vertical-banner`
custom flag was switched from DB pricing to a code table exactly like Mast Flags.
- **New** `src/lib/vertical-pricing.ts` — self-contained price/SKU/weight tables
  encoded verbatim from the owner's spec. 2 sizes (`100x300`, `150x450`), 3
  routes: `ciclo-china` (Module 6, China 3wk, SKU `VBAN-VAL-*`), `ciclo-nl`
  (Module 7, NL 3–5d, `VBAN-EXP-*`), `hemptex-nl` (Module 8, Hemptex NL 4wk,
  `VBAN-HEM-*`). Standard tiers only (1/5/10/25/50/100; no bulk/overseas tier).
  Same helper API shape as `mast-pricing.ts` (`VERTICAL_PRICES`,
  `VERTICAL_WEIGHTS_GRAMS`, `VERTICAL_SKUS`, `VERTICAL_ROUTE_META`,
  `resolveVerticalRoute`, `toVerticalSize`, `verticalTierPrice`,
  `verticalRoutesForMaterial`). Routing per material: **CiCLO → NL + China,
  Hemptex → NL only** (one route).
- **New** `src/lib/rect-flags.ts` — the shared **"rectangular-flag" engine**.
  `getRectConfig(slug)` returns a uniform `RectConfig` for `mast-flags` and
  `vertical-banner` (null for every other flag → Beach etc. stay DB-driven). It
  adapts the two pricing modules into one interface (`sizes`, `routeOrder`,
  `routeMeta`, `qtyTiers`, optional `altTiers`/`altRoute`, `finishing`,
  `resolveRoute`, `toSize`, `tierPrice`, `skuFor`, `weightFor`). Mast's finishing
  options + the overseas alt-tier (`altRoute: "hemptex-overseas"`,
  `altTiers: 100/200/500/1000`) live here; Vertical has no finishing
  (`finishing: []`) and no alt tier. **`RectFinishing` also carries an optional
  `minSize?: string` for Step 5 size-gating — see the 2026-06-30 "Step 5
  Finishing size-gating" entry above (Mast Clips/Grommets ⇒ 100×150 cm and
  above; the gate hides + clears smaller-size selections).**
- **Refactor** of the three configurator files: the per-slug `isMast` /
  `flagSlug === "mast-flags"` branches in `page.tsx`, `Configurator.tsx`, and
  `QuoteWidget.tsx` were **replaced with a single `rect = getRectConfig(slug)`
  code path**. Both products now share the delivery-route reveal, the
  size+route price sync, the alt-tier relabel (driven by `rect.altRoute`), and
  the Add-to-Cart SKU/weight derivation. No more 150-line JSX duplication.
  Quantity-tier `data-fc-id` changed `mast-q-*` → `rect-q-*` (functional no-op;
  nothing keys on it). `page.tsx` lost its local `MAST_FINISHING` /
  `MAST_ROUTE_ORDER` / `MAST_QTY_TIERS` constants (now in `rect-flags.ts`).
- **Quantity step gate fixed:** the Quantity & Pricing container was gated on
  `flag.pricings.length > 0`, so Vertical (no DB pricing rows) rendered no tier
  cards. Now `rect || flag.pricings.length > 0` — rect flags always render the
  code-driven tiers regardless of DB rows (also hardens Mast against losing its
  DB pricing rows). Verified live: `/custom-flags/vertical-banner` renders all 3
  routes + the 6 `rect-q-*` tiers; `/custom-flags/mast-flags` unchanged.
- **Known notes:** (a) `vertical-pricing.ts` weights — only the China module
  ships per-piece "Weight (Est.)" (490 g / 940 g); the two NL routes reuse those
  figures as a conservative estimate, flagged `TODO(weight): confirm`. (b)
  Vertical has **no finishing/configuration step** (no data supplied) — it falls
  through to the DB Configuration step, which is empty, so the step is skipped.
  (c) Vertical sizes/routes/tiers are CODE-driven; any DB size/pricing rows for
  `vertical-banner` are ignored on the configurator (same as Mast). (d) Intervlag
  already maps `vertical-banner → BN`. `tsc --noEmit` clean; the only eslint
  hits on the touched files (an `<a href="/">` brand link + a pre-existing
  `flagSlug` exhaustive-deps warning) predate this change._

---

_2026-06-23 (admin removed) — **Admin quote surface deleted — quotation is
fully offline; Mast aligned to the same flow.** Owner: there is no admin side.
- **Deleted** the `src/app/admin/quote/[ref]/` tree (`page.tsx` +
  `AdminQuoteForm.tsx`) and `src/app/api/admin/quote/route.ts` — the entire
  `src/app/admin` + `src/app/api/admin` trees are gone. (These had been rebuilt
  earlier today as an "optional pricing tool" after the 2026-06-17 removal; now
  removed again, for good, per owner.)
- **Edited** `src/app/api/checkout/request-quote/route.ts` — rewrote the header
  doc comment + the `amount_total_cents` note to describe the offline
  completion path (business prices the carrier rate and follows up by
  email/bank transfer); dropped the `/admin/quote/[ref]` → `/api/admin/quote`
  references. The endpoint's runtime behaviour is unchanged: validate the
  Zone 3 + >2 kg trigger, insert `awaiting_shipping_quote`, email the business
  the `Quotation-<ref>.pdf` + the customer a plain "received" notice, redirect
  to `/order/awaiting-quote`.
- **No admin token / env** — `ADMIN_API_TOKEN` is no longer read by any code
  (it was only used by the deleted route). `renderQuoteRequest` /
  `renderQuoteReady` / `renderQuotationCopy` in `email-templates.ts` are now
  orphaned (defined, never imported — kept exported, harmless).
- **Consequence (accepted):** an intercepted order stays `awaiting_shipping_quote`
  forever in-app; the `quoted` status, `shipping_quote` pseudo-line, `/quote/[ref]`,
  and `/api/quote/[ref]/pay` are all vestigial. This is intentional — the quote
  is settled entirely offline.
- **Mast Flags quotation = same path as Beach Flags.** Mast has no
  quote-specific logic of its own: a mast line is just a `custom` cart line that
  flows through the shared cart → `/checkout` → weight-based Cart Interceptor.
  Heavy mast orders (e.g. `200x300` China at 850 g/pc) that hit Zone 3 + >2 kg
  land in the exact same offline `request-quote` flow. Nothing mast-specific to
  maintain for quoting.
- `tsc --noEmit` + `eslint` clean on touched files; routes still compile._

_2026-06-23 (Mast Flags) — **Mast Flags (rectangular) configurator + pricing
SHIPPED.** New custom-flag product (`slug: mast-flags`) with its own pricing
engine, gated entirely on `flag.slug === "mast-flags"` so Beach + all other
flags are untouched. Spec: [`skills/mast-flags.md`](skills/mast-flags.md).
> **Superseded by the "Vertical Banners" entry above:** the `isMast` /
> `flagSlug === "mast-flags"` gating described below was later replaced by the
> shared `getRectConfig(slug)` engine (`src/lib/rect-flags.ts`), which now drives
> both Mast Flags and Vertical Banners. `mast-pricing.ts` and its data are
> unchanged — only the per-slug UI branching moved into the rect engine._
- **New** `src/lib/mast-pricing.ts` — self-contained (does NOT touch
  `pricing-modules.ts`). 6 sizes (`20x30`…`200x300`), 4 routes:
  `ciclo-nl` (CiCLO Express NL 3–5d, SKU `MAST-EXP-*`), `ciclo-china`
  (CiCLO China 3wk, `MAST-VAL-*`), `hemptex-nl` (Hemptex NL 4wk, `HEM-NL-*`),
  `hemptex-overseas` (Hemptex Portugal 2mo / MOQ 100, `HEM-IN-*`). Prices
  verbatim from the owner's tables. `MAST_PRICES`, `MAST_WEIGHTS_GRAMS`
  (per-route — China fabric is heavier), `MAST_SKUS`, `MAST_ROUTE_META`,
  `resolveMastRoute(material,deliveryId)`, `toMastSize`, `mastTierPrice`
  (snaps to largest tier ≤ qty; null below MOQ / size-not-in-route),
  `mastRoutesForMaterial`. Route-aware quantity tiers: **1/5/10/25/50/100**
  for the first 3 routes; **100/200/500/1000** (MOQ 100, only sizes
  `100x150`+`150x225`) for the overseas Hemptex route.
- **`page.tsx`** (gated `isMast`): NO model step (mast has no `models`);
  Material reuses the existing CiCLO/Hemptex cards; **Delivery** renders all 4
  route cards (`data-fc-type="delivery"`, `data-fc-id`=route,
  `data-delivery`=material) — the client shows only the 2 for the chosen
  material; **Size** renders the 6 `MAST_SIZES` (`data-fc-id`=`100x150` etc.);
  **Quantity** renders 6 `pricing` tier cards (client fills price + relabels
  for overseas); **Finishing** step (Rope & Loop / Clips / Grommets, €0;
  Clips/Grommets carry a "100×150 cm and above" note). Passes
  `<Configurator slug={flag.slug}>` (sets `data-flag-slug` on the island root).
- **`Configurator.tsx`** (`isMast` read from `data-flag-slug`): delivery step
  stays visible for both materials and filters `.bf-dopt` by
  `data-delivery === material`; `syncPrices` mast branch reads
  material+delivery+size → `resolveMastRoute`+`toMastSize` → rewrites each tier
  card's price via `mastTierPrice`, relabels the 6 cards to 100/200/500/1000
  (hiding cards 5–6) for the overseas route, "—"+`is-disabled` when no price.
- **`QuoteWidget.tsx`**: for mast, Add-to-Cart derives `catalogSku`/`weightGrams`
  from `MAST_SKUS`/`MAST_WEIGHTS_GRAMS` (route×size) instead of the beach
  helpers; material change clears delivery (no auto-pick); design +€75 via the
  existing `designService` option.
- **Verified via headless Chrome** (puppeteer-core, since removed): CiCLO NL +
  100x150 → €23.58/21.44/16.93/15.55/15.26/15.20; Hemptex shows only its 2
  routes; Hemptex Portugal + 150x225 → tiers relabel to 100/200/500/1000 =
  €44.96/40.03/34.79/30.11, extras hidden — all match the spec tables. `tsc` +
  `eslint` clean. Beach + vertical-banner still render 200 (no mast leakage).
- **Why prices can look "empty":** they show "—" until **material + Production
  & Delivery route + size** are ALL selected (same gating as Beach; the route
  is a required step for mast). A stale page (loaded before recompile) also
  shows "—" — hard refresh.
- **Open follow-ups:** (a) Clips/Grommets are NOT yet dynamically disabled for
  sizes < 100x150 (they render with a note — `mastTierPrice` doesn't gate
  finishing); (b) Enterprise (100+) "direct contact prompt" not implemented;
  (c) overseas route label = "Portugal/2 months" (configurator-flow wording)
  but priced from the "India" HEM-IN table — owner to confirm which is canonical;
  (d) `200x300 Qty-1 = €133.85` kept verbatim in BOTH CiCLO modules — confirm
  not a copy/paste artifact; (e) no dedicated mast tile art (uses
  `ICONS.sizeDefault`/`configDefault`); (f) mast sizes/routes are CODE-driven,
  not DB — the 4 DB size rows + 8 pricing rows for mast are now ignored on the
  configurator. Intervlag already maps `mast-flags → RV`._

_2026-06-23 (redirect fix) — **"Not Found" after clicking Request Shipping
Quote — fixed.** `/api/checkout/request-quote` built its redirect from
`NEXT_PUBLIC_SITE_URL` (`https://betterflags.com`), so on localhost the browser
bounced to the LIVE domain → 404. Now returns a **relative**
`/order/awaiting-quote?ref=…` (same fix already applied to the dev checkout
fallback — see §"Stripe-less DEV fallback"). Verified the page returns 200.
`tsc` + `eslint` clean._

_2026-06-23 (interceptor fix) — **Zone 1/2 heavy carts no longer wrongly hit
the Request-Quote flow.** Bug: `quoteShipping()` returned `"manual"` for **any
zone over 10 kg** (the matrix tops out at 10 kg → fell through to manual for all
zones). So a Zone 1 (NL) 30 kg cart showed "Manual quote required" + the Request
Shipping Quote button on `/checkout`, but `/api/checkout/request-quote` rejected
it ("does not qualify — use standard checkout") because the server correctly
applied the PDF rule (**Zone 3 + >2 kg only**) — a dead end. Per the PDF, Zones
1 & 2 are always "standard operation" (instant payment active). Fix: the
over-matrix (>10 kg) fallthrough in `src/lib/shipping-rates.ts#quoteShipping`
now returns `"manual"` ONLY for Zone 3; Zones 1 & 2 return `"carrier"` (billed
after order, payment stays active). This makes `quoteShipping(...).kind ===
"manual"` **exactly equal** to "Zone 3 + >2 kg" everywhere, so the `/checkout`
gate (`isManualQuote`) and the request-quote server now share one predicate.
`request-quote` was also switched to test `quoteShipping(...).kind !== "manual"`
(dropping its private `zone !== 3 || grams <= 2000` copy + the
`TRIGGER_WEIGHT_GRAMS` constant). `ShippingQuote.carrier.bracket` is now nullable
(the only reader, `/checkout` line ~322, already used `?.label ?? "—"`). Verified
at the boundaries: 2000 g Z3 → fixed, 2001 g Z3 → manual, 30 kg Z1 → carrier,
30 kg Z3 → manual. `tsc` + `eslint` clean._

_2026-06-23 (final flow) — **Quotation is now delivered at REQUEST time:
business gets the PDF, customer gets a plain success notice.** Owner-locked
behaviour (supersedes the earlier "team notification → admin prices → customer
gets PDF" design):
- **`/api/checkout/request-quote`** (the moment a customer clicks Request a
  quote) now sends BOTH emails: (1) **business** → `QUOTE_NOTIFICATION_EMAIL`
  (okapoka for testing) gets the **Quotation PDF attached** + a short
  `renderQuotationRequest` cover note (this is the document the owner acts on);
  (2) **customer** → a simple `renderQuotationReceived` success notice listing
  the **items they ordered** — NO PDF, NO payment link. The PDF at this stage is
  built with `amount_total_cents: 0` → total = items subtotal (shipping not
  priced yet; the owner quotes/handles shipping offline).
- **`/api/admin/quote`** (optional pricing tool) now emails **only the business**
  the priced PDF (`renderQuotationCopy`, incl. shipping). It **no longer emails
  the customer** — the customer only ever receives the request-time notice.
- The old `renderQuoteRequest` ("Enter shipping cost" notice) and `renderQuoteReady`
  (customer "review & pay") templates are retired/unused (kept exported).
  `renderQuotationRequest` + `renderQuotationReceived` + `renderQuotationCopy`
  are the live quotation templates.
- **Hardened** `quotation-pdf.ts#winAnsi()` with a catch-all so any non-WinAnsi
  glyph (0xFFFD replacement char, emoji, CJK) becomes "?" instead of crashing
  PDF generation (`® × · €` still render). Verified end-to-end: request →
  `200`, business PDF generated, customer notice sent. `tsc` + `eslint` clean._

_2026-06-23 (bugfix) — **`/api/checkout/request-quote` was returning 500 on
every "Request a quote" click — fixed.** Root cause: the route called
`cartTotalGrams()` server-side, but that function lived in `src/lib/cart.ts`
which is a `"use client"` module → Next.js threw *"cartTotalGrams is on the
client. It's not possible to invoke a client function from the server"* at
runtime (a framework 500 with no JSON body, so the client only saw a generic
500). This was a latent bug from when the endpoint was first written — it had
**never actually run**; the original "code-traced" verification missed it.
Fix: extracted `cartTotalGrams` into a new server-safe module
`src/lib/cart-weight.ts` (no directive); `cart.ts` now re-exports it (so the
`/checkout` client import is unchanged) and the route imports it from
`cart-weight`. Also wrapped the route's DB+email section in a try/catch so any
future failure returns a JSON `{error}` instead of an empty framework 500.
Verified: a Zone-3 (US) + >2 kg payload now returns `200 { reference, url }`
and the team notification email sends to `okapokafernado@gmail.com`. (Diagnosed
via the live dev log at `.next/dev/logs/next-development.log` — handy when a
route 500s with no body.) `tsc` + `eslint` clean._

_2026-06-23 (latest) — **Quotation recipients + payment reworked.** Owner
clarification: the **business** is the primary target of the quotation, and the
**customer** should just get a success confirmation — payment is arranged
offline (no Pay-Now link). Changes in `/api/admin/quote`:
- The `Quotation-<ref>.pdf` is built once and emailed to **both**: the business
  (`QUOTE_NOTIFICATION_EMAIL` — okapoka for testing, `contact@betterflags.eu` in
  prod) via new `renderQuotationCopy`, and the customer via the reworked
  `renderQuoteReady` (now a simple "your quotation is ready 🎉" confirmation +
  reference/total card + the attached PDF; **the orange "Review & pay" CTA was
  removed**). The business send is unconditional; the customer send needs a
  `customer_email`.
- `renderQuoteReady` lost its `quoteUrl` param; `/quote/[ref]` +
  `/api/quote/[ref]/pay` stay in the tree but are no longer linked (payment
  offline). Admin form/page success copy updated to stop promising a Pay-Now
  link. `tsc` + `eslint` clean; both templates render-checked._

_2026-06-23 (later) — **Quotation PDF attachment — matches the owner's
reference design (`2026-0006.pdf`).** The customer "quote ready" email now
carries a `Quotation-<ref>.pdf` attachment, built entirely FROM THE CUSTOMER
ORDER (line items, quantities, prices, the manual shipping line, grand total,
and the ship-to address the customer entered). Mirrors the Moneybird-style
reference: purple/black header band with the white **BETTER FLAGS · LEAVE NO
TRACE** badge + concentric orange/yellow arc decoration, big **QUOTATION** title
+ customer-name subtitle, FROM (purple text + purple bar) / TO (grey bar) grey
boxes, a DOCUMENT · NUMBER · DATE · DUE DATE meta row (grey underlines), a
purple-headed line-items table (Quantity · Description · Price · Total · VAT,
European number format `1.143,10` / `0,00%`), a purple grand total, COMMENTS +
PAYMENT DETAILS boxes, and a dark footer band. Contact details match the
reference VERBATIM (FROM `contact@hemptex.earth` + VAT/Register/IBAN; footer
`betterflags.eu · niek@betterflags.eu · +31 85 2033509` / `EarthStore B.V. ·
Ronde Tocht 11, Amsterdam, NL 1507 CC`; PAYMENT DETAILS `Niek on +31638731699 ·
niek@hemptex.earth`).
- **New** `src/lib/quotation-pdf.ts` — `renderQuotationPdf(input)` (pdf-lib,
  A4, serverless-safe — same approach as job-order / customer-invoice PDFs) +
  `QuotationInput` / `QuotationLine` types. WinAnsi guard, long-reference
  auto-fit (shrinks the NUMBER value so it can't bleed into DATE), footer on
  every page (`Page x/y`).
- **New** `src/lib/quotation-logo.ts` — base64 WHITE version of the
  `public/images/bf_flags.jpeg` badge (sharp: negated-grayscale → alpha, white
  RGB), so it reads on the purple header with a transparent background.
  Regenerate via the sharp snippet if the badge art changes.
- **New** `src/lib/quotation.ts` — `buildQuotationInput(order)` /
  `buildQuotationPdf(order)` map a `stripe_orders` row → the PDF. Product lines
  (`rtb`/`custom`) become rows with spec sub-lines; the `shipping_quote` line
  becomes "Shipping costs: <country>"; total trusts `amount_total_cents`. VAT is
  a flat `0,00%` (B2B shifted tax). Due date = quote date + 14 days.
- **Ship-to now persisted.** `/api/checkout/request-quote` appends a
  `{ kind: "ship_to", … }` pseudo-line to `items` (no schema column exists) so
  the quotation's TO block is the customer's own address. The quote page +
  admin page items-table filters were widened to also skip `ship_to`.
- **Wired** in `/api/admin/quote`: the customer email send now attaches the
  PDF (best-effort — a PDF failure drops the attachment but still sends).
  Verified by rendering a sample order to PDF + rasterizing (pdf-to-img,
  dev-only, since removed) — layout matches the reference. `tsc` + `eslint`
  clean._

_2026-06-23 — **Quotation flow (3rd email type) rebuilt — team notification +
customer quotation.** Completes the Cart Interceptor loop that was left with no
completion path after the admin surface was removed 2026-06-17. Two halves:
1. **Team notification.** `/api/checkout/request-quote` now emails
   `renderQuoteRequest` to `QUOTE_NOTIFICATION_EMAIL` (new env; defaults
   `okapokafernado@gmail.com` for testing — set `contact@betterflags.eu` in
   prod) right after persisting the `awaiting_shipping_quote` row. Carries
   reference / customer / destination / weight / cart lines + an "Enter
   shipping cost" button to `/admin/quote/[ref]`. `replyTo` = customer email.
   Best-effort try/catch — never blocks the customer redirect. Added a
   `describeLine()` helper for the cart summary.
2. **Admin set-shipping + customer quotation.** New
   `src/app/admin/quote/[ref]/page.tsx` + `AdminQuoteForm.tsx` (single EUR
   input, live total preview, reads `localStorage["bf-admin-token"]`) →
   **new** `POST /api/admin/quote` (`{reference, shippingCents}`, guarded by
   `ADMIN_API_TOKEN` — header `x-admin-token` or body; open when unset).
   Validates status is `awaiting_shipping_quote`, appends an idempotent
   `shipping_quote` line, recomputes `amount_total_cents`, flips → `quoted`,
   emails the customer `renderQuoteReady` with the `/quote/[ref]` Pay Now link.
   Downstream (`/quote/[ref]` page, `/api/quote/[ref]/pay`, Stripe webhook →
   `paid`) was already intact and unchanged.
New env: `QUOTE_NOTIFICATION_EMAIL`, `ADMIN_API_TOKEN` (both in `.env.local`).
`tsc --noEmit` + `eslint` clean on all touched/new files. See Known Gaps §10.13._

_2026-06-22 — **Customer invoice email: zig-zag bottom edge fixed (was a solid
purple strip covering the teeth).** The torn-ticket strip under the Order
Summary panel (`src/lib/email-templates.ts#renderCustomerInvoice()`) put the
white notches at the **top** corners (`linear-gradient(135deg/225deg, #fff 25%,
…)`), so the saw-tooth sat hidden against the purple panel above and the whole
**bottom** edge stayed solid purple — reading as a blue "tip" capping the
points. Fix: move the white notches to the **bottom** corners (`45deg`/`315deg`),
deepen the cut `25% → 50%`, and set `background-position: bottom`. Now the purple
forms real teeth pointing **down** into the page-white, flush against the panel
at the top — matching the on-site `/checkout` clip-path. `background-color`
stays `${BRAND_PURPLE}` so Outlook still degrades to a flat purple strip.
One-line CSS change; no structural/copy change._

_2026-06-22 — **Job Order Ship-To now comes from checkout (was hardcoded) +
accessory SKUs render in the configurator listing.** Two unrelated changes:

1. **Job Order "Shipping & Contact Info" de-hardcoded.** The block previously
   printed a constant `SHIP_TO` (Production Partner / Better Flags / Dokkum, NL
   / +31 85 2033 509 / niek@betterflags.eu) on every Job Order email + PDF. It
   now renders the **shopper's** checkout shipping + contact info.
   `sendJobOrderEmail(reference, customItems, customer?)` gained a 3rd arg
   (`JobOrderCustomer` = {name, company, address, phone, email});
   `buildShipTo()` maps it onto the existing `shipTo` shape and falls back to
   the `SHIP_TO` placeholder ONLY when neither name nor address is known.
   `job-order-pdf.ts` drops empty Ship-To rows (no more "—" rows for the
   uncollected Company / a missing phone). Callers: **dev fallback**
   (`/api/checkout`, the local test path) passes the `/checkout` form fields
   directly; **webhook** resolves the address in priority order session
   `collected_information.shipping_details` → the attached Stripe **Customer's**
   `shipping` (the real source under Decision #2 — `shipping_address_collection`
   is OFF and the address is pre-filled on the Customer, so the session block is
   usually empty) → `customer_details` billing fallback. Production Notes
   (140GSM Hemptex constraint, finishing rules, packaging label) were left
   intact — they're standard per-route instructions, not customer data. See
   §10.14. **Known latent gap (not fixed):** the customer-invoice `shipTo` in
   the webhook still reads only `collected_information ?? customer_details` and
   does not consult the Customer object, so it can show the billing address.

2. **Accessory SKU chips.** The accessory listing matched DB cards to PDF
   Module 4 by name but only overrode the *price*, never the SKU — and the card
   didn't display a SKU at all. The match helper (`matchPdf`) now returns
   `{ price, sku }` and stamps both onto the matched DB card (`skuCode: a.skuCode
   ?? pdf.sku`; a real populated `accessories.sku_code` still wins).
   `AccessoryCard.tsx` renders the SKU beneath the name as a low-contrast
   monospace chip (matching `CartLineItems#SkuChip`). Surfaces the 11 Module-4
   codes even while Webflow/Supabase `accessories.sku_code` is 0/20 populated.
   **Display-only** — `ACCESSORY_EVENT` still carries only
   id/name/price/image/quantity, so accessory SKUs don't yet flow into the cart
   line / Stripe metadata. See §6.2.

`tsc --noEmit` + `eslint` clean on all touched files (`job-order.ts`,
`job-order-pdf.ts`, `webhook/route.ts`, `checkout/route.ts`,
`custom-flags/[slug]/page.tsx`, `AccessoryCard.tsx`)._

_2026-06-22 — **Customer invoice email: header logo fixed (hosted public PNG) +
header polish.** The header logo was a broken image in the inbox — it
referenced `${siteUrl}/images/bf_flags.jpeg`, unreachable on localhost / when
`NEXT_PUBLIC_SITE_URL` is unset, so it rendered as a broken icon inside an
awkward white tile. **Researched the right way to embed email images**
(Mailtrap / Twilio-SendGrid / Designmodo): Gmail **strips base64 data URIs**
and Outlook blocks them (so the "base64 like the PDF" idea does NOT work in
Gmail — pdf-lib bakes bytes into the PDF binary, which is unrelated to HTML
email); CID inline attachments are unreliable in webmail; a **publicly-hosted
image URL is the only universally reliable method** (a hosted PNG/JPEG on a
CDN; note an SVG URL still fails in Gmail/Outlook — see the 1% logo bullet
below).
- **Fix:** the white logo is uploaded to **Supabase public storage**
  (`design-uploads/email-assets/bf-logo-white.png`, 360px PNG) and referenced
  by the stable public URL constant `EMAIL_LOGO_URL` in
  `src/lib/customer-invoice.ts` — independent of `NEXT_PUBLIC_SITE_URL`, so it
  renders in Gmail/Outlook/Apple Mail and in local dev sends. (Owner authorized
  the storage write.) To swap the logo: re-upload (upsert) that PNG path; the
  URL stays the same. The PDF renderer is unaffected (it embeds
  `JOB_ORDER_LOGO_PNG_BASE64` itself, never reads `input.logoUrl`).
- `src/lib/email-templates.ts#renderCustomerInvoice()` — header now renders the
  **white logo directly on the purple band** (no white tile, `margin-left:auto`
  right-aligned, 118×84), and the 1% For The Planet logo bumped to 120px wide
  to match the on-site checkout panel. Rest of the layout already mirrors the
  `/checkout` purple Order Summary (heading, item count, line rows, totals,
  donation line, torn-ticket zigzag edge).
- **1% For The Planet logo also hosted as PNG** (same reason): the donation
  block previously referenced the Webflow **SVG**
  (`…695deb4b274d6e234b5a664f_Logo.svg`), which Gmail/Outlook don't render. Now
  rasterized (480×241 PNG) and uploaded to
  `design-uploads/email-assets/onepct-for-the-planet.png`; the hardcoded URL in
  `email-templates.ts#renderCustomerInvoice()` points there. Kept the official
  colored art (a flat-white recolor would merge the globe + "1%" into one blob);
  matches the on-site checkout panel. The PDF only renders the donation as
  text, so it needed no logo change.
- An intermediate CID-inline attempt (`src/lib/email-logo.ts` base64 +
  `EmailAttachment.contentId`) was **reverted** in favour of the hosted URL —
  do NOT reintroduce base64/CID for email images; use a public URL.
- Both email logos live in Supabase public storage under
  `design-uploads/email-assets/` (`bf-logo-white.png`,
  `onepct-for-the-planet.png`); re-upload (upsert) to swap, URLs stay stable.
- Verified by rendering the template to HTML (tsx) + headless-Chrome screenshot
  that fetched the REAL Supabase URLs over the network: both logos render, panel
  matches checkout. `tsc --noEmit` + `eslint` clean._

_2026-06-22 — **Customer invoice now shows an Estimated delivery date (from the
production module).** The invoice (HTML email + PDF) prints an **Estimated
delivery** row in the meta/info card, derived from the order's material +
delivery routing lead time:
- Hemptex® → 3 weeks (21 cal days); CiCLO® + Interflag NL (express) → 5 working
  days (~7 cal days); CiCLO® + China (standard) → 3 weeks. Mirrors the Job
  Order's `targetDeliveryFromRoute`.
- **New shared constants** `MODULE_LEAD_DAYS` + `MODULE_LEAD_LABEL` in
  `pricing-modules.ts` (keyed by `ModuleKey`).
- `customer-invoice.ts#estimateDeliveryDate()` resolves each custom line's
  module via `resolveModule(material.id, delivery.id)`, takes the **longest**
  lead across lines (the order ships when its slowest line is ready), and
  formats `now + days` (en-GB). Unresolvable module → defaults to 21 days.
  **Pure-RTB orders → null** (no production ETA, row omitted).
- `CustomerInvoiceInput` gained `estimatedDelivery?: string | null`; rendered as
  a bold row after "Date" in `email-templates.ts#renderCustomerInvoice()` and
  via `metaRow(...)` in `customer-invoice-pdf.ts`. Both omit the row when null.
- Verified module→lead resolution (tsx) + headless-Chrome screenshot of the
  email. `tsc --noEmit` + `eslint` clean._

_2026-06-22 — **Beach Flags "Base Configuration" step — fixed hardware-foundation
radios.** The Configuration step (§6 step 6) was DB-driven (`flag.configurations`).
For **Beach Flags only** (`flag.slug === "beach-flags"`) it's now three fixed
single-select options (`BASE_CONFIG_OPTIONS` in `custom-flags/[slug]/page.tsx`),
title renamed to **"Base Configuration"**:
- Flag Only — `Included` (€0)
- Include Frame — +€24.95
- Complete Set (Frame + Bag) — +€38.95
Prices are the NL hardware-add-on surcharges from
`pricing-modules.ts#HARDWARE_ADDONS`. Non-beach flags keep the DB-driven
"Configuration" render unchanged. Rendered with the SAME `.config-options` /
`data-fc-type="configuration"` markup, so the QuoteWidget selection + the
accordion step (Configurator) work untouched; `available.configuration` still
keys off `.config-options` existing, so a choice is required (Flag Only is a
valid €0 pick).
- **Pricing model = one-time surcharge** (kept the existing config behaviour:
  `flagsSubtotal = quantity * perFlag + configPrice`, added ONCE, not ×qty).
  ⚠️ Frame/Bag are physical per-flag hardware, so 10 flags + Complete Set
  currently adds €38.95 total, not €389.50 — flip `configPrice` to per-flag in
  `QuoteWidget` if the owner wants it to scale. Flagged, not assumed.
- **Intervlag finishing map updated** (`intervlag-skus.ts#CONFIG_FINISHING`):
  added `"Include Frame" → [FRAME]` and `"Complete Set (Frame + Bag)" →
  [FRAME, BAG]`; legacy `"Flag + Frame"` / `"Luxury Set"` kept for old orders.
  Job Order finishing displays the name as-is (no change needed). Partially
  addresses Known Gap §10.7 (NL hardware prices now surface via this step; the
  separate routing-aware `HARDWARE_ADDONS` menu is still not a distinct UI).
- `tsc --noEmit` + `eslint` clean. Adds to the beach-flag-only-logic-on-a-
  shared-route pattern (§9)._

_2026-06-22 — **Customer invoice email layout polish (receipt + closing).**
Tightened `renderCustomerInvoice()` (`email-templates.ts`) using generic
invoice-email conventions; the purple Order Summary panel (the `/checkout`
design) is unchanged in structure, only refined:
- **Order meta info card:** order reference / date / ship-to now sit in a light
  lavender card (`#F6F4FB` / `#ECE9F8` border, 12px radius) with label-left /
  value-right rows, instead of loose text under the intro.
- **Order Summary heading** bumped 18→20px to read closer to the on-site panel.
- **Receipt torn-ticket edge refined:** the bottom zig-zag teeth shrunk from a
  chunky 14px to a fine 9px (purple points on page-white, mirroring the
  `/checkout` clip-path). Still a CSS double-linear-gradient that degrades to a
  flat purple strip in Outlook.
- **Bottom area redesigned:** the lone "Questions about your order?" line (which
  read as empty/unfinished under the panel) is replaced by a centered "Need a
  hand?" closing + a proper centered brand footer (BETTER FLAGS wordmark,
  tagline, address, mailto link).
- No copy of any third-party design — generic patterns only. `tsc` + `eslint`
  clean; verified via headless-Chrome screenshot._

_2026-06-19 — **Homepage marquee overlap re-fixed (supersedes the 2026-06-18
padding approach).** The yellow "Built to Last" belt was still overlapping at
the **seam** (copy A's trailing item meeting copy B's leading item — two
adjacent `Built to Last`). Root cause: spacing came from three stacked sources
— the mover's `padding-left`, each `.m_item`'s own `padding-left`, AND a flex
`gap` — and `gap`/`padding-left` only add space *before/between* items, so the
**last item of each copy had no trailing space of its own**. The seam gap then
depended on the next copy's leading padding, didn't match the internal gap, and
collapsed into visible text overlap. Fix (`src/app/globals.css`): remove
gap/padding spacing entirely and put **one uniform `margin-right: 3rem` on every
`.section_marquee .m_item`** (also zero the mover `gap`/`padding-left` and item
`padding-left`). Because every item — including each copy's last — carries the
same trailing margin, the within-copy gap and the seam gap are identical by
construction; nothing to drift. Still scoped under `.section_marquee` to beat
`better-flags.webflow.css` (incl. its responsive mover `gap`) without
`!important`. Verified on the live dev server via CDP by forcing the seam into
view — the two `Built to Last` items are evenly spaced. The page.tsx markup
(both copies `marquee_mover stats`, second `aria-hidden`) is unchanged from the
2026-06-18 entry below._

_2026-06-19 — **Customer invoice now also ships as a PDF attachment.** Every
paid order's confirmation email (`sendCustomerInvoiceEmail` in
`src/lib/customer-invoice.ts`) now attaches `Invoice-<ref>.pdf` alongside the
existing HTML body (additive — the inline HTML invoice is unchanged). The PDF
is rendered by **new** `src/lib/customer-invoice-pdf.ts#renderCustomerInvoicePdf()`
(pdf-lib, A4, serverless-safe — same approach as the Job Order PDF) and mirrors
the purple `/checkout` **Order Summary** card: brand-purple `#5757DB` header
band (wordmark + base64 white logo top-right), intro + reference/date + ship-to,
then the purple summary panel with per-line CUSTOM badge / SKU chip (Courier) /
per-piece weight / details, right-aligned qty + line total, the
subtotal/weight/shipping/total stack + "excl. VAT", the 1% donation line, and a
white receipt zig-zag bottom edge (`drawSvgPath`).
- **Base64 logo:** the top-of-card image is embedded from
  `src/lib/job-order-logo.ts#JOB_ORDER_LOGO_PNG_BASE64` (the white BF·CiCLO
  logo, reused) so it renders inside the PDF with no filesystem/network
  dependency. It reads directly on the purple band (no white tile needed).
- **Per-line thumbnails** are fetched best-effort from their (absolute)
  `imageUrl` and embedded (PNG/JPEG only, 5s timeout); any failure just drops
  that one thumbnail. Unlike the HTML email, the PDF can't reference a remote
  URL, so unreachable/localhost images simply render the white tile with no
  picture — never a broken PDF.
- **WinAnsi guard:** pdf-lib's standard Helvetica is CP1252-only, so every
  dynamic string is routed through `winAnsi()` (e.g. the "≈" in the weight
  label → "~", smart quotes/ellipsis/bullets normalized) before measure+draw.
- **Best-effort:** PDF generation is wrapped in try/catch in the sender — a
  failure logs and the HTML invoice still sends without the attachment, never
  blocking the order. `tsc --noEmit` + `eslint` clean._

_2026-06-18 — **Verified: Job Order email is custom-flags-only (no code
change).** Re-audited all callers after the customer-invoice work. Only two
callers exist (`grep sendJobOrderEmail`): the Stripe webhook and the
`/api/checkout` dev fallback. Gated at THREE independent layers — (1) caller
gate: webhook `if (session.metadata?.has_custom === "1")`
([webhook/route.ts:257](src/app/api/stripe/webhook/route.ts)) and dev fallback
`if (hasCustom)` ([checkout/route.ts:410](src/app/api/checkout/route.ts)), where
`has_custom`/`hasCustom` flips true ONLY inside the custom-items loop; (2) both
callers pass `items.filter(isCustomItem)` so RTB lines are stripped before the
call; (3) `sendJobOrderEmail` re-filters with `isCustomItem` and
`if (customs.length === 0) return` ([job-order.ts:174](src/lib/job-order.ts)).
A pure ready-to-buy order (stock products + accessories) sends NO Job Order.
The **customer invoice** is the deliberate counterpart — it fires for EVERY
paid order (RTB or custom). Confirms the long-standing §"Job Order is
CUSTOM-FLAGS-ONLY" guarantee still holds._

_2026-06-18 — **Homepage marquee (yellow "Built to Last" belt) overlap
fixed.** The infinite belt is two identical `.marquee_mover` copies each
animating `translateX(0 → -100%)` (`@keyframes marquee` in
`src/app/globals.css`). The two copies had **mismatched widths** — the first
was `marquee_mover stats` (1.5rem item gap), the second only `marquee_mover`
(4rem gap from `better-flags.webflow.css`) — so each translated -100% of a
*different* width, drifted out of sync, and the text collided at the seam.
Fix: (1) `src/app/page.tsx` second copy now also gets `marquee_mover stats`
(+ `aria-hidden` since it's a visual dupe); (2) `globals.css` removes the
inter-copy gap on `.section_marquee .marquee` (`column-gap:0`) and re-adds that
spacing as `.section_marquee .marquee_mover { padding-left:1.5rem }`, so
`-100%` (incl. padding) lands copy B exactly where copy A started — seamless,
seam spacing matches item spacing. Scoped under `.section_marquee` to beat the
Webflow CSS without `!important`. **(SUPERSEDED 2026-06-19 — the padding/gap
approach still collapsed at the seam; replaced by a uniform per-item
`margin-right`. See the 2026-06-19 entry above. Do NOT reintroduce the mover
`padding-left` trick.)**_

_2026-06-18 — **Customer invoice email redesign — now mirrors the on-site
cart row.** `renderCustomerInvoice()` (`src/lib/email-templates.ts`):
(1) Better Flags logo moved to the **top-right** of the purple header
(two-column table — wordmark left, 90×64 logo right, proportional to the
600×425 source so it isn't distorted); the header logo is now
the owner-supplied **`/images/bf_flags.jpeg`** wordmark (copied from
`Downloads\betterflags\bf_flags.jpeg`, 693×493) set inside a **white rounded
tile** so the black "Leave No Trace" mark reads on the purple — replaces the
old white-PNG ref. (2) each line now renders a **64×64
white rounded product thumbnail on the left** (image → details → price,
3-column row) — only when a line `imageUrl` exists, no placeholder otherwise;
(3) custom lines show a white **"CUSTOM" badge** (new optional
`InvoiceLine.isCustom`); (4) the purple panel has a **receipt zig-zag bottom
edge** (CSS gradient triangles in page-white #ffffff, top corners rounded
only — degrades to a flat purple strip in Outlook).
**Image plumbing (new):** the order snapshot now carries `imageUrl`. Added to
`ItemSnapshot` (both arms) in `src/app/api/checkout/route.ts` — RTB =
`sku.main_image_url`, custom = cart line `imageUrl` — so BOTH the webhook
(prod, reads `stripe_orders.items`) and the dev fallback get it for free.
Threaded through `InvoiceSnapshotItem` → `buildInvoiceLines()` → `InvoiceLine`
in `src/lib/customer-invoice.ts`. NOTE: thumbnails/logo only render in the
inbox if the URLs are absolute + publicly reachable — set
`NEXT_PUBLIC_SITE_URL` (the broken-logo render was a localhost site URL, not a
template bug). `tsc --noEmit` clean._

_2026-06-18 — **Customer invoice / order-confirmation email SHIPPED.**
Every paid order now emails the shopper a receipt styled like the purple
`/checkout` Order Summary panel (brand `#5757DB`, white Better Flags |
CiCLO logo, SKU chips, per-piece weight, Items subtotal / **Order costs**
(flat €25 when the order has ≥1 custom line — see §18) / Cart weight /
Shipping (Zone N) / Total / "excl. VAT" + the 1% donation line). Sent to
the customer email — distinct from the production Job Order (which stays
custom-only, recipient `PRODUCTION_EMAIL`). The Order costs row is split
out of the items subtotal so the breakdown still sums to the total.
- **New** `src/lib/email-templates.ts#renderCustomerInvoice()` +
  `CustomerInvoiceInput`/`InvoiceLine` types — self-contained HTML doc
  (does NOT use `emailShell`; it has its own purple-panel layout).
- **New** `src/lib/customer-invoice.ts#sendCustomerInvoiceEmail()` — shared
  builder + sender. `buildInvoiceLines()` turns the `stripe_orders.items`
  snapshot into rows; custom lines derive the catalog SKU (stored → else
  `toShape`/`toSize` → `buildCatalogSku`, Beach family) and per-piece weight
  (stored → else `BEACH_FLAG_WEIGHTS_GRAMS`). Best-effort: no email →
  logs + returns; never blocks the order.
- **New asset** `public/images/BF-CiCLO-Logo-white.png` (600×425, white
  logo on transparent, generated from `BF-CiCLO-Logo.svg` via `sharp` —
  SVG is unreliable in Gmail/Outlook, so the email references this PNG by
  absolute URL `${siteUrl}/images/BF-CiCLO-Logo-white.png`).
- **Wired** in both order paths: `/api/checkout` dev fallback (Stripe-less)
  sends it right after the Job Order block; the Stripe webhook
  (`checkout.session.completed`) now loads the order row once
  (`items, amount_total_cents, currency`) and sends the invoice for EVERY
  order before the custom→Intervlag dispatch. Shipping zone/eur/kind +
  total weight come from `session.metadata`; ship-to from
  `collected_information.shipping_details`.
- Same SendGrid transport + `restart dev server after .env.local` caveat
  applies (see §12). `tsc --noEmit` + scoped `eslint` clean. Preview
  artifact: `invoice-preview.html` (gitignore/scratch).

_Last updated: 2026-06-17 — **Job Order: black-band spec + SKU always rendered;
SendGrid deliverability root-caused.**

- **Black band spec.** Beach Flag + CiCLO® material + Feather model now emits
  "Black band" in the Job Order finishing line (email + PDF). `requiresBlackBand()`
  in `src/lib/job-order.ts`, appended inside `finishingDescription()`. Detection:
  material id/name `ciclo`, model name contains `feather` or SKU `-FE-`, and a
  beach signal (SKU `BEACH…` / flagName / flagSlug). Owner-confirmed.
- **SKU column now always populates.** Lines previously showed "—" when the cart
  item carried no stored `catalogSku`. New `lineSku()` in `src/lib/job-order.ts`
  prefers the stored SKU, else re-derives `BEACH-EXP-{FE|SQ}-{S|M|L}` from
  model+size (`toShape`/`toSize` → `buildCatalogSku`). Renders in both the
  line-item table and the PDF (`job-order-pdf.ts:421`). Only "—" when shape/size
  can't be resolved. `tsc --noEmit` clean. **Applies to future sends only** —
  already-emailed orders keep their original document.
- **Email "Processed but not delivered" root-caused (config, not code).** Live
  DNS on `betterflags.eu`: DMARC `p=reject`; SPF `v=spf1 include:spf.privateemail.com
  include:_spf.google.com ~all` (no `include:sendgrid.net`); SendGrid DKIM CNAMEs
  `s1/s2._domainkey` present but `em.betterflags.eu` CNAME **missing** → SendGrid
  domain auth never fully verified → mail fails SPF+DKIM alignment → receivers
  drop it under `p=reject`. Also: `contact@betterflags.eu` (the FROM, hard-coded
  `src/lib/email.ts:18`) is on SendGrid's **bounce suppression** list; MX is
  Google Workspace and the real inbox is `Niek@betterflags.eu`. **SendGrid free
  trial ends 2026-06-20.** Fix path (owner action, no code required): complete
  SendGrid Sender Authentication for `betterflags.eu` (add all CNAMEs incl. `em…`,
  click Verify), add `include:sendgrid.net` to SPF, make/redirect the FROM mailbox
  + clear it from Suppressions, and upgrade the SendGrid plan before the 20th.
  Optionally lower DMARC to `p=quarantine` while verifying. Captured as rows in §12._

_2026-06-17 — **Admin manual-quote surface REMOVED + legal
checkboxes confirmed deferred.** Owner decision: no admin panel/dashboard is
needed yet, so the minimal admin quote tool was deleted rather than expanded.
- **Deleted** `src/app/admin/quote/[ref]/page.tsx`,
  `src/app/admin/quote/[ref]/AdminQuoteForm.tsx`, and
  `src/app/api/admin/quote/route.ts` (the whole `src/app/admin` +
  `src/app/api/admin` trees).
- **Edited** `src/app/api/checkout/request-quote/route.ts` — dropped the
  admin-notification email and the `/admin/quote/[ref]` link; removed the
  now-unused `sendEmail` + `renderQuoteRequest` imports and the `ADMIN_EMAIL`
  constant; rewrote the header doc comment. The endpoint still validates the
  Zone 3 + >2 kg trigger server-side and persists the order as
  `awaiting_shipping_quote`, then redirects to `/order/awaiting-quote`.
- **Consequence (known, accepted):** an intercepted order now has **no
  completion path** — it stays `awaiting_shipping_quote` forever until an admin
  tool is rebuilt. `/quote/[ref]` + `/api/quote/[ref]/pay` remain in the tree
  but can't be advanced to `quoted`. `renderQuoteRequest` + `renderQuoteReady`
  in `email-templates.ts` are orphaned (kept exported for a future rebuild).
  `/order/awaiting-quote` copy still mentions a "quotation with a Pay Now link"
  that will not currently arrive — minor over-promise, left as a copy follow-up.
- **Legal compliance checkboxes — STILL NOT IMPLEMENTED (deferred per owner).**
  The two mandatory PDF §4 consents — (1) "I agree to the standard terms of
  purchase and B2B shifted tax criteria" and (2) the DDU notice "international
  shipping rates cover freight only; import duties, local taxes and customs
  clearance fees are the buyer's responsibility (Duty Unpaid)" — are NOT on
  `/checkout`. The only checkbox there is "Billing address same as shipping".
  When implemented they must be server-validated and gate the Place Order /
  Request Shipping Quote button. See Known Gaps §10.13.
- `tsc --noEmit` clean; `eslint` clean on the edited route. SendGrid Job Order
  email path is unaffected (verified working separately the same day).

**Same-day diagnostics (2026-06-17), no code change:**
- **Job Order email "stopped working" was a stale dev server, not a bug.**
  End-to-end proof: `renderJobOrderPdf()` + `sendJobOrderEmail()` run fresh
  return `{ ok: true, id }` and SendGrid returns HTTP 202 to the production
  address. Root cause: the running dev server predated edits to
  `src/lib/job-order.ts` + `src/lib/job-order-pdf.ts`, so it served stale code.
  Fix = restart `npm run dev`. Captured as a row in §12. Reminder: locally the
  Job Order fires from the `/api/checkout` Stripe-less dev fallback (because
  `STRIPE_SECRET_KEY` is empty), and `sendEmail()` SILENTLY no-ops (logs +
  returns ok) if `SENDGRID_API_KEY` isn't loaded at startup.
- **Supabase read-only MCP added** at `.mcp.json` (project scope):
  `https://mcp.supabase.com/mcp?project_ref=psjhorqfducctgsfhmbg&read_only=true`.
  Needs one-time interactive auth (`claude /mcp` → supabase → Authenticate) +
  a Claude Code restart to go live. **Caution:** the previously-loaded
  `supabase` MCP in-session resolved to the *wrong* project (the MobileCRM DB —
  Persons/Opportunities/Reservations), not Better Flags. Always target
  `project_id=psjhorqfducctgsfhmbg` when querying via the project-scoped tool.
- **DB-verified SKU state** (Better Flags project): `skus.sku_code` populated
  **0 / 34** rows, `accessories.sku_code` populated **0 / 20** rows — both
  columns exist (migration `0003` applied) but are entirely NULL. Custom Beach
  Flag SKUs are generated from code (`BEACH_FLAG_SKUS` / `buildCatalogSku()`),
  not stored in the DB, so that side needs nothing. Confirms the §11 owner
  follow-up (populate via Webflow + `npm run sync`) is still outstanding._

_Earlier 2026-06-16 — **Job Order email + full admin-quote workflow
SHIPPED.** Both halves now wired end-to-end: every paid custom order
emails a Job Order to production; every Cart Interceptor quote request
runs the admin → customer → Pay Now loop. Closes the remaining open
work on Known Gap §10.13 (admin dashboard + Payment Link email — see
new partial status below). Full design captured in
[`skills/jobOrderEmail.md`](skills/jobOrderEmail.md).
- **New** `src/lib/email.ts` — Resend wrapper. FROM
  `Better Flags <contact@betterflags.eu>`. Missing-key fallback logs and
  returns ok so dev environments keep working. `emailShell()` envelope
  + `escapeHtml()` shared.
- **New** `src/lib/email-templates.ts` — `renderJobOrder()`,
  `renderQuoteRequest()`, `renderQuoteReady()`. Each returns
  `{ subject, html }`. HTML mirrors the PDF field set, not pixel match.
- `src/app/api/stripe/webhook/route.ts` — adds
  `productionRouteLabel()` (Hemptex / Interflag NL / China resolution
  from selections), `targetDeliveryFromRoute()`, `finishingDescription()`,
  `sendJobOrderEmail()`. Wired into `checkout.session.completed` BEFORE
  the Intervlag dispatch loop. Try/catch isolated — send failure logs
  but never blocks the paid update or the XML dispatch. Single
  recipient `okapokafernado@gmail.com` for now (plays Hemptex + China
  both per owner). **[SUPERSEDED 2026-07-08 — recipient is now route-driven and
  the hardcoded gmail was removed; see §10 #14.]**
- **New** `src/app/api/admin/quote/route.ts` — POST
  `{ reference, shippingCents, adminToken? }`. Guarded by
  `ADMIN_API_TOKEN` env var; open when unset (dev). Validates row is in
  `awaiting_shipping_quote`, appends a `kind:"shipping_quote"`
  pseudo-line to `items`, recomputes `amount_total_cents`, flips status
  to `quoted`, emails the customer the quote-ready link.
- **New** `src/app/admin/quote/[ref]/page.tsx` +
  `AdminQuoteForm.tsx` — minimal landing reached from the admin
  notification email. Shows customer + cart, single EUR input, posts
  to `/api/admin/quote`. Token comes from
  `localStorage["bf-admin-token"]`.
- **New** `src/app/quote/[ref]/page.tsx` + `PayNowButton.tsx` —
  customer-facing quotation page (FROM Better Flags / TO customer /
  date / reference / items table / manual shipping row / total). Three
  states keyed off `stripe_orders.status`: `awaiting_shipping_quote`
  → "awaiting carrier rate" amber notice; `quoted` → Pay Now CTA;
  `paid` → success notice. Same field set as `quotationform bf.pdf`
  with brand UI/UX. Public URL (reference = bearer, same model as
  Stripe Payment Links).
- **New** `src/app/api/quote/[ref]/pay/route.ts` — fresh Stripe Checkout
  Session for the quoted total (single line, no per-item breakdown on
  Stripe). Reuses the same `client_reference_id`, so the existing
  webhook flips the row to `paid` and triggers the Job Order email
  exactly like a standard order. Carbon-copy of the `paid` path —
  no separate webhook event needed.
- `src/app/api/checkout/request-quote/route.ts` — now also fires the
  admin-notification email (`renderQuoteRequest`) with a button linking
  to `/admin/quote/[ref]`. Failure to send logs but does not block the
  customer redirect.
- `src/app/order/awaiting-quote/page.tsx` — copy nudged to mention "a
  quotation with a Pay Now link" so the customer expectation matches
  what they actually receive.

**Email transport: SendGrid** (migrated from Resend 2026-06-17). `src/lib/email.ts`
now uses `@sendgrid/mail` — `sendEmail()` contract (`{ ok, id }`) is unchanged,
so the three call sites (stripe webhook Job Order, checkout request-quote,
admin quote) are untouched. Returned `id` comes from the `x-message-id` response
header. Production recipient for the Job Order is `PRODUCTION_EMAIL` env
(defaults to `okapokafernado@gmail.com`). **[SUPERSEDED 2026-07-08 — recipient
is route-driven; hardcoded gmail default removed; see §10 #14.]**

**Job Order builder extracted to `src/lib/job-order.ts`** (2026-06-17). The
`sendJobOrderEmail(reference, customItems)` fn + `StoredCustomItem`/`isCustomItem`
moved out of the stripe webhook into a shared lib so two callers render the
SAME Job Order email. The webhook now imports them; `TURNAROUND_DAYS` +
Intervlag dispatch stay in the webhook.

**Job Order now sent as a PDF attachment** (2026-06-17). `sendJobOrderEmail`
builds a `JobOrderInput`, renders it to a real PDF via new
`src/lib/job-order-pdf.ts#renderJobOrderPdf()` (uses **pdf-lib** — pure JS, no
headless browser / native deps, serverless-safe), and attaches it as
`JobOrder-<PO>.pdf`. The email BODY is now a short branded cover note (key
facts + "open the attachment"), not the full HTML table. PDF generation is
wrapped in try/catch — on failure it logs and sends the cover note WITHOUT the
attachment so production still gets the notice. `sendEmail()` gained an
optional `attachments: EmailAttachment[]` field (base64 content → SendGrid
attachment, `disposition: "attachment"`). `renderJobOrder()` in
email-templates.ts is now unused (kept exported for reference/reuse).

**Job Order PDF redesign + Finishing column** (2026-06-17). `job-order-pdf.ts`
was reworked for a modern, clean look modelled on `Better_Flags_Job_Order_V3.pdf`:
a large "JOB ORDER" masthead with right-aligned brand + dark accent rule, a
soft-panel two-column details card (`PANEL_BG` + `RULE` border), a striped
line-items table (`HEADER_BG` header, `ZEBRA` alt rows, orange-accent
"Line Items" underline), an amber Production Notes panel with an `ACCENT`
left bar, and a centered footer. **Finishing is now its own table column**
(SKU · Description · **Finishing** · Dimensions · QTY · Print File) instead of
being crammed under the description. Each finishing part renders as a bold
label over its wrapped value. The source label is tagged **"Finishing:"** (not
"Config:") — changed in `job-order.ts#finishingDescription()` so the PDF, the
column, and the (legacy) HTML email all read consistently. `wrapLines()` now
hard-breaks over-wide tokens, hyphen-first, so catalog SKUs like
`BEACH-EXP-SQ-L` wrap inside the SKU column instead of bleeding into
Description. `JobOrderInput` shape is unchanged — pure rendering change.

**Masthead logo + bold detail labels** (2026-06-19). Two PDF tweaks in
`job-order-pdf.ts`: (1) the details-card labels (PO Number, Date Issued,
Ship To, …) now render in the **bold** font (`drawSection`); values
unchanged. (2) The right-aligned "BETTER FLAGS" masthead text is replaced
by the **BF·CiCLO logo** (34pt tall, right-aligned, no background). Source
art `public/images/BF-CiCLO-Logo-white.png` is white-only, which is
invisible on the white page, so it's **recolored to brand navy (#2c3a52)
with the original alpha preserved** and embedded as base64 in
`src/lib/job-order-logo.ts` — a transparent navy logo that reads on white.
Regenerate that module with `sharp` if the logo changes: extract the source
alpha channel, joinChannel onto a navy `create` base, PNG → base64. Embedded
(not filesystem-read) so the PDF has no runtime fs dependency. `JobOrderInput`
still unchanged.

`finishingDescription()` assembles the Finishing column from up to three parts
joined by ` · `, in order: `Finishing: <configuration>`, a literal
`Black band` token when `requiresBlackBand()` is true, then
`Accessories: <name> ×<qty>, …`. **Black band rule** (owner-confirmed
2026-06-17, see open-item #14): emitted only for Beach Flag + CiCLO® material +
Feather model — detected from material id/name `ciclo`, model name `feather`
or catalog SKU `-FE-`, and a beach signal (SKU `BEACH…` / flagName / flagSlug).
Empty result falls back to `"Standard finishing."`.

**Custom-flags collection grid — curated order** (2026-06-17, reordered
2026-06-30). The `/custom-flags` grid no longer follows the raw
`listCustomFlags()` order (`is_featured` → `name`). `src/app/custom-flags/page.tsx`
defines `CUSTOM_FLAG_ORDER = ["vertical banner", "beach flags", "mast flags",
"car flags"]` and stable-sorts the fetched flags by case-insensitive display name
(rank by index; unlisted names get `length` and, since `Array.sort` is stable,
keep their default order appended after). Result: top row Vertical Banner + Beach
Flags, bottom row Mast Flags + Car Flags. **Scope: this page only** — the home
page `CustomFlagHoverList` still uses the default order. The keys are display
names, so renaming a flag in Webflow/Supabase requires updating the array.

_2026-06-30 (owner request) — **Mast Flags ↔ Boat Flags** swap:_ `"mast flags"`
replaced `"boat flags"` in slot 3, so Mast Flags takes Boat Flags' former curated
position and Boat Flags drops to the default tail (where Mast Flags previously
appeared). Car Flags (slot 4) is unchanged.

**Job Order is CUSTOM-FLAGS-ONLY** — guaranteed at 3 layers: webhook gates on
`metadata.has_custom === "1"`; checkout dev fallback gates on `hasCustom`; and
`sendJobOrderEmail` itself re-filters with `isCustomItem` and early-returns on
zero custom lines. A pure ready-to-buy order (accessories/stock products)
sends NO Job Order email — those are fulfilled from stock, never production.

**Job Order — exact firing conditions (troubleshooting checklist).** A Job
Order email is sent when ALL of the following hold:
  1. **The order contains ≥1 custom-flag line** (`kind: "custom"`). RTB-only
     carts send nothing — this is by design, not a bug.
  2. **The order reaches a paid state**, via ONE of two triggers:
     - PROD: Stripe `checkout.session.completed` webhook with
       `metadata.has_custom === "1"` ([webhook/route.ts:194](src/app/api/stripe/webhook/route.ts)).
     - DEV (no `STRIPE_SECRET_KEY`): `/api/checkout` marks the order paid
       immediately and calls `sendJobOrderEmail` directly
       ([checkout/route.ts:402](src/app/api/checkout/route.ts)).
  3. **`sendEmail` can transmit.** With `SENDGRID_API_KEY` set it sends via
     SendGrid (returns `{ ok, id }`). With the key UNSET, `sendEmail` logs the
     payload and returns `{ ok: true, id: null }` WITHOUT actually sending —
     so a missing key looks like success in the return value but produces no
     email. Check the terminal for `[email] SENDGRID_API_KEY not set`.
  Recipient is `PRODUCTION_EMAIL` (defaults to `okapokafernado@gmail.com`).
  **[SUPERSEDED 2026-07-08 — recipient is route-driven; hardcoded gmail default
  removed; see §10 #14.]**
  Verified working end-to-end 2026-06-17 (dev fallback + SendGrid, real send
  accepted with an `x-message-id`). Common false alarms: dev server serving
  stale modules after an edit (restart `npm run dev`), RTB-only test cart, or
  Gmail spam/Promotions routing.

**Stripe-less DEV fallback in `/api/checkout`** (2026-06-17). When
`STRIPE_SECRET_KEY` is unset, the checkout route skips Stripe entirely:
persists the order as `paid`, fires `sendJobOrderEmail()` for custom lines,
and redirects to a **relative** `/order/success?ref=…` (relative so the
browser stays on the current origin — an earlier version used
`NEXT_PUBLIC_SITE_URL`, which is `https://betterflags.com`, and bounced local
tests to the live domain → "Not Found"). Lets the owner test the
order → Job Order email pipeline locally without Stripe. Impossible in prod
(key always set). Standard-checkout path only — Zone-3/>2 kg still routes to
request-quote on the client. Logs `[checkout:dev] … marked paid WITHOUT
payment. Job Order email: <result>` each time (result is the `sendEmail`
`{ ok, id }` so you can confirm delivery from the server log).

**SendGrid verified working** (2026-06-17): a live diagnostic send from/to
`contact@betterflags.eu` returned HTTP 202, so the sender is verified and the
transport is good. NOTE: the provided API key is scope-restricted to
`mail.send` — it CANNOT read `/v3/verified_senders` or `/v3/whitelabel/domains`
(both 403), so verification status can only be checked by an actual send.
GOTCHA that bit us: `.env.local` is only read at server startup — after adding
`SENDGRID_API_KEY` the dev server MUST be restarted or sends silently skip
(key reads as unset → `sendEmail` logs and returns ok).

**Open follow-ups owner action:**
- Email is live (SendGrid 202 confirmed). Just remember: **restart the dev
  server** after any `.env.local` change or sends silently no-op. Watch for
  `[email] sendgrid error:` in logs if a real send ever fails.
- `ADMIN_API_TOKEN` env var in prod. Browser console of an admin user
  runs `localStorage.setItem("bf-admin-token", "<token>")` once.
- Zone 3 / 1–2 kg rate sanity check — code currently has €23.95 (from
  PDF I read). Owner pasted €25.95 in one message; reopen
  `src/lib/shipping-rates.ts` if the higher value is correct.
- ~~Per-production-route recipient split (Hemptex partner address vs
  CiCLO China vs CiCLO NL Interflag)~~ **DONE 2026-07-08** — recipients are now
  route-driven via `src/lib/fulfillment-routes.ts` (`HEMPTEX_NL_EMAIL` /
  `INTERVLAG_ORDER_EMAIL` / `CICLO_CN_EMAIL`, each falling back to
  `PRODUCTION_EMAIL`). Owner action remaining: paste the real partner addresses
  into those env vars. See §10 #14.
- Hemptex routing expansion (NL 4 weeks vs Portugal 2 months MOQ 100):
  owner mentioned this update during the Job Order PR but explicitly
  scoped it out. Configurator still locks Hemptex to a single 3-week
  NL path. Track as a separate skill.

`tsc --noEmit` clean. Scoped `eslint` clean across all 10 touched/new
files. Owner can verify the customer flow end-to-end without
`SENDGRID_API_KEY` by tailing the server logs — every `sendEmail()` call
prints the recipient + subject when the key is missing._

_Earlier 2026-06-16 — **Cart Interceptor gate + placeholder Request
Quote flow SHIPPED.** Closes the *trigger* half of Known Gap §10.13. PDF
"Cart Interceptor Logic" mandates that Zone 3 (RoW) + cart > 2 kg
disables all instant-payment gateways (Apple Pay / Google Pay / Cards)
and forces Invoice Payment / Request Quote mode. The trigger detection,
UI gate, and persistence are wired; the *admin manual-quote dashboard*
and *Stripe Payment Link email* (steps 2 + 3 of the PDF admin workflow)
remain open for the full Cart Interceptor PR.
- **New** `src/app/api/checkout/request-quote/route.ts` — stub endpoint.
  Re-validates the trigger conditions server-side (zone 3 + grams > 2000;
  client-only bypass is rejected with 400), validates the address +
  email, inserts `stripe_orders` row with `status: 'awaiting_shipping_quote'`
  and `amount_total_cents: 0` (total locked until admin sets shipping),
  returns `{ reference, url: /order/awaiting-quote?ref=… }`.
- **New** `src/app/order/awaiting-quote/page.tsx` — placeholder
  confirmation screen. Intentionally minimal copy per owner ask: "leave
  the invoice and quote empty screen or empty modals". Shows the
  reference, clears the local cart (reuses `ClearCartOnMount` from
  `/order/success`), and provides Back-to-home / Keep-browsing links.
  No quote details, no payment link — those land with the full
  Interceptor PR.
- `src/app/checkout/page.tsx` — `canSubmit` no longer blocks on
  `isManualQuote`; instead the submit handler branches to
  `/api/checkout/request-quote` when in manual mode. The amber banner
  copy updated to "Invoice Payment / Request Quote mode" (verbatim PDF
  language). The Payment Info card is swapped for a purple-tinted
  "Instant payment unavailable" notice that explicitly names Apple Pay /
  Google Pay / cards as disabled. The Place Order button changes label
  to "Request Shipping Quote" and color to brand purple (`#5757DB`) in
  this state.
- `stripe_orders.status` is a free-text column with no CHECK constraint
  (verified via Supabase MCP), so the new `awaiting_shipping_quote`
  value lands without a migration.

Test scenarios verified by code-trace:
- 10 × Beach Flags Square S (2.0 kg = boundary) → still `kind:"fixed"`
  via "1 – 2 kg" bracket. Total 2.0 kg ≤ 2000 g → standard flow.
- 11 × Beach Flags Square S (2.2 kg) shipping to US → bracket "2 – 10 kg"
  + Zone 3 → `kind:"manual"` → invoice mode UI swaps in, button reads
  "Request Shipping Quote", POSTs to /api/checkout/request-quote, lands
  on /order/awaiting-quote with the reference shown.
- 11 × Beach Flags Square S shipping to NL → same weight but Zone 1 →
  `kind:"carrier"` (€0 + "Carrier rate — billed after order") → standard
  Stripe flow, no interceptor.
- Bypassing the disabled state by manipulating client state still gets
  rejected by the server-side trigger re-check in
  `/api/checkout/request-quote`.

`tsc --noEmit` clean; lint clean on touched files. Cart Interceptor §10.13
is now PARTIALLY implemented — trigger + gate + persistence done, admin
dashboard + Payment Link email follow-up still per
`skills/cartInterceptor.md`._

_Earlier 2026-06-16 — **Shipping rate matrix SHIPPED.** `/checkout`
now computes a live shipping cost from cart weight × destination zone, per
PDF page 10. Closes Known Gap §10.12. Code added/changed:
- **New** `src/lib/shipping-zones.ts` — `ALLOWED_COUNTRIES` (20 countries,
  the single source of truth replacing the inline list previously
  duplicated in `/checkout/page.tsx` and `/api/checkout/route.ts`),
  `zoneFor(cc) → 1|2|3`, `zoneLabel(zone)`.
- **New** `src/lib/shipping-rates.ts` — `SHIPPING_RATE_BRACKETS` (5 rows,
  verbatim from PDF), `quoteShipping(grams, zone) → {kind:"fixed"|"carrier"|"manual", ...}`,
  `formatShippingValue()`, `shippingRowLabel()`.
- `src/lib/cart.ts` — adds `cartTotalGrams(items)` (Σ `weightGrams × quantity`,
  null/missing → 0 per Decision #4).
- `src/app/checkout/page.tsx` — drops the inline `ALLOWED_COUNTRIES`
  array; imports the shared one; computes `cartGrams` + `shippingQuote`
  live; renders a `Cart weight` row + `Shipping (Zone N — <label>)` row
  between Items subtotal and the Total `<hr>`; adds the "Some items have
  unknown weight" hint when any line has null weight; renders an amber
  manual-quote banner above the panel when route hits `kind:"manual"`;
  disables Place Order in that state; Shipping Method form card now
  shows the live zone label + bracket + price (no longer the static "No
  shipping methods are available" placeholder); POSTs the `shipping`
  form to `/api/checkout` as `shippingAddress`.
- `src/app/api/checkout/route.ts` — accepts `shippingAddress` in body,
  validates required fields + country code against `ALLOWED_COUNTRIES`,
  recomputes `zone + quoteShipping(totalWeightGrams, zone)`; returns
  `400 {error:"manual_quote_required"}` on `manual`; drops
  `shipping_address_collection`; creates a Stripe **Customer** with the
  shipping address pre-filled and passes `customer: customer.id` to the
  session so Stripe does not re-collect (Decision #2); adds one
  `shipping_options` entry with the computed fixed amount (or €0 +
  carrier-rate label for Decision #3); session metadata gains
  `shipping_zone`, `shipping_kind`, `shipping_eur` alongside the
  existing `total_weight_grams`; logs a console.warn for any custom
  line that came in with zero weight (Decision #4 visibility).

Test scenario verified by code-trace: 10 × Beach Flags Square S resolves
to `weightGrams=200` from `BEACH_FLAG_WEIGHTS_GRAMS` at add-to-cart →
`cartTotalGrams = 2000` → Country NL/BE → `quoteShipping(2000, 1)` →
bracket "1 – 2 kg" → €9.20. Switching the Country select live re-runs
the quote without a round-trip. The 1% donation row remains
display-only (NOT added to `Total`) as before.

`tsc --noEmit` clean; `npx eslint` clean on the touched files (only
pre-existing minified-bundle warnings remain repo-wide). Cart Interceptor
follow-up (Zone 3 + >2 kg → Request Quote workflow with admin manual
shipping + Payment Link email) still pending per `skills/cartInterceptor.md`._

_Earlier 2026-06-16 — **Shipping rate matrix decisions locked.** No code
shipped yet; `skills/weightAndShipping.md` now carries an "Implementation
decisions — LOCKED (2026-06-16)" section that closes 7 open questions ahead of
the build:
- **#1 Scope** — this PR is the rate matrix only. The Cart Interceptor (Zone 3 + >2 kg invoice-only flow, mandatory T&C / DDU checkboxes, `awaiting_shipping_quote` status, admin manual-quote dashboard, Stripe Payment Link email) stays a separate follow-up per `skills/cartInterceptor.md`. The matrix PR renders a disabled Place Order + amber banner when a manual-quote cell is hit, but does NOT wire the actual Request Quote workflow.
- **#2 Address source of truth** — the `/checkout` left-column form is authoritative. Stripe session is created with the address pre-filled and `shipping_address_collection` REMOVED, so Stripe doesn't re-collect / re-edit it. Eliminates the divergence risk where a Stripe-side country swap would mismatch the rate already charged.
- **#3 "Carrier Rate" cells** (Zones 1 & 2 at 2–10 kg) — proceed with €0 shipping + transparent note ("Carrier rate — billed after order"). NOT routed through the manual-quote flow; that's Zone 3 only.
- **#4 Missing/NULL weight** — treat as `0 g`. Server logs `console.warn` with the SKU id. Rationale: blocking sales over an unpopulated Webflow field is worse than under-quoting; smallest-bracket fallback matches the skill's stated default.
- **#5 Shipping line placement** — between "Items subtotal" and the `<hr>` divider in the purple Order Summary. Row order: `Items subtotal` → `Cart weight` → `Shipping (Zone N — <label>)` → `<hr>` → `Total`. Label format: `Zone N — <label>` where label is `NL/BE` / `EU` / `Rest of World`. **Cart weight IS surfaced** (reversed same day after owner re-ask: "display also how the weight is calculated") — formatted via the existing `formatWeight()` helper. Row stays visible at 0 g with a "some items have unknown weight" hint when any line is missing weight.
- **#6 Live update** — updates the instant the Country select changes. No "Calculate" button.
- **#7 Manual-quote button state** — disabled Place Order + amber banner above the panel pointing the user to email the team (placeholder copy; Interceptor PR replaces this). Carrier-rate cells do NOT disable the button.
The Engineering checklist in the skill file has been updated to match (owner unit + decisions ticked off; the file list, `/checkout/page.tsx` wiring, and `/api/checkout/route.ts` changes remain to do). Known Gaps §10.12 still open; will close in the implementation PR._

_Earlier 2026-06-15 — **SKU + weight measurement SHIPPED.**
Migration `supabase/migrations/0003_sku_and_weight.sql` is in the repo
(owner runs it once in Supabase Studio → SQL Editor): adds
`accessories.sku_code text NULL`, `accessories.weight_grams integer NULL`,
`skus.weight_grams integer NULL`, `custom_flag_sizes.weight_grams integer NULL`.
Code wired end-to-end:
- New helpers `src/lib/catalog-sku.ts` (`buildCatalogSku`) and
  `src/lib/format-weight.ts` (`formatWeight`).
- `pricing-modules.ts` gained `BEACH_FLAG_SKUS` + `BEACH_FLAG_WEIGHTS_GRAMS`
  (the 6 Beach Flag codes + Feather/Square × S/M/L = 200/300/400 g, same per
  shape per owner confirmation).
- `scripts/sync-webflow.ts` reads new Webflow fields: `sku` on accessories
  (catalog SKU), `weight-grams` on accessories + skus + custom_flag_sizes.
  Integer grams convention documented in the file.
- `src/lib/shop.ts` surfaces `skuCode` + `weightGrams` on `ProductSku`,
  `CustomFlagAccessory`, `CustomFlagSize`.
- `src/lib/cart.ts` — `RtbCartItem` and `CustomCartItem` carry optional
  `catalogSku` + `weightGrams`. Additive only; no version bump, legacy lines
  still load.
- `ProductBuyForm.tsx` passes SKU + weight from the selected variant.
- `QuoteWidget.tsx` calls `buildCatalogSku({family:"beach", shape, size})`
  + looks up `BEACH_FLAG_WEIGHTS_GRAMS` at Add-to-Cart.
- `CartLineItems.tsx` renders a monospace SKU chip + "≈ X g/kg per piece"
  weight annotation on both row types. Respects `onDark` theme.
- `/api/checkout/route.ts` adds `catalog_sku` + `weight_grams` to each
  Stripe line's `product_data.metadata` and aggregates
  `metadata.total_weight_grams` on the session.
- `intervlag-xml.ts` untouched per Q4 decision (catalog SKU stays internal).
`tsc --noEmit` clean. Known Gaps §10 and §11 closed (implemented).
Owner follow-up: (1) add `weight-grams` field on Webflow SKUs, Accessories,
and Custom Flag Sizes collections; (2) populate `sku` on the 11 Accessory
rows with the PDF codes; (3) run the migration via Supabase Studio;
(4) run `npm run sync`._

_Earlier 2026-06-15 — **All four `skuSetup.md` open questions
resolved.** Owner locked: Q1 weight stays `weight_grams` integer (PDF's
`weight_kg` mandate overridden); Q2 Beach Flag SKUs generated by
`buildCatalogSku()` reading literals from `pricing-modules.ts` (no DB
rows for variants); Q3 `accessories.sku_code text NULLABLE` column,
populated via Webflow sync, no UNIQUE constraint for v1; Q4 catalog
SKU stays internal (NOT embedded in Intervlag XML). The `accessories`
migration co-ships `sku_code` + `weight_grams` in a single ALTER —
single deploy, no adjacent column-add migrations. `skuSetup.md` and
`weightAndShipping.md` updated to remove the open-questions sections;
both now lock the decisions in a table at the top. Known Gaps §10.11
updated. Implementation gated on owner sign-off of the migration draft._

_Earlier 2026-06-15 — **SKU convention spec added.**
`skills/skuSetup.md` now exists with the full design for the two SKU
families from the PDF: `BEACH-EXP-{FE|SQ}-{S|M|L}` for Beach Flags (six
deterministic codes, generated from configurator state — never
authored), and the 11 `ACC-{TYPE}-{VARIANT}` codes already encoded in
`MODULE_4_ACCESSORIES`. Locks the catalog-vs-Intervlag SKU distinction
("EXP" is a literal prefix, NOT a route discriminator — same code
appears in all three production modules with different dimensions), the
`buildCatalogSku()` function signature, where the chip renders on cart
lines, and how the SKU flows into Stripe `product_data.metadata` +
`stripe_orders.items` JSON. Four open questions documented in the file
for owner sign-off: Q1 weight unit alignment with `unit_measurement.md`,
Q2 custom-flag variant SKU storage shape (builder vs `custom_flag_skus`
table vs per-size column), Q3 whether accessories get a `sku_code` DB
column, Q4 whether the catalog SKU flows into Intervlag XML. Known Gaps
§10.11 updated to reflect the spec exists._

_Earlier 2026-06-15 — **Two new Download-Template combinations shipped**
(implemented from `skills/designconfig-hemptexfeather.md` +
`skills/designconfig-hemptexsquare.md`): **Hemptex® Event/Feather** (S/M/L =
60×230, 70×330, 70×430 cm) and **Hemptex® Sign/Square** (S/M/L = 85×200,
85×305, 85×410 cm — the first `square` model). Both extend the existing
`templates.config.ts` registry + `DownloadTemplate.tsx` (no new component):
`ModelKey` gained `square`, `MaterialKey` gained `hemptex`, `TemplateSpec`
gained optional `cornerRadiusCm`; `toTemplateModel`/`toTemplateMaterial`
matchers widened; the component now reads the live material display name
(modal title/specs no longer hardcode "CiCLO®") and renders a corner-radius
spec row for square. Source contour PDFs copied to
`public/templates/{feather,square}/hemptex/{S,M,L}/`; `.ai`/`.psd` slots point
at the PDF placeholder (`TODO`), and bleed/safe/sleeve/DPI/corner-radius are
defaults mirrored from CiCLO® feather (`TODO: confirm`). `tsc --noEmit` +
`eslint` clean. See §6.2.1._

_Earlier 2026-06-15 — **Two new Download-Template skill specs added**
(designs only, no code touched): `skills/designconfig-hemptexfeather.md`
(Hemptex® Event/Feather — S/M/L = 60×230, 70×330, 70×430 cm) and
`skills/designconfig-hemptexsquare.md` (Hemptex® Sign/Square — S/M/L = 85×200,
85×305, 85×410 cm, and the first `square` model branch). Both extend the
existing `DownloadTemplate.tsx` + `templates.config.ts` rather than adding new
components. Source pattern PDFs (`Pattern Beachflag {Event,Sign} {S,M,L} …` in
`Downloads\betterflags\`) are contour-only — black cut line / red bleed, no text
specs — so dimensions are read from filenames (height × width) and bleed/DPI/
safe-margin are flagged `TODO: confirm`. `.ai`/`.psd` assets not yet supplied.
See §6.2.1._

_Earlier 2026-06-15 — **Four new skill specs added** (no code touched).
Restudied the source PDF *"Developer Implementation Document: Beach Flags &
Accessories"* and split the work into discrete, ship-sized specs in
`skills/`:
- `weightAndShipping.md` — Zone (NL/BE / EU / RoW) × weight-bracket rate
  matrix from PDF page 10; consumes the weight column from
  `unit_measurement.md`. Flags one conflict for owner: PDF says
  `weight_kg (Decimal)` but the unit_measurement skill locked grams
  integer — pick one before either ships.
- `cartInterceptor.md` — Zone 3 + over 2 kg → block instant payment,
  force "Request Shipping Quote" mode with admin manual shipping +
  Stripe Payment Link follow-up. Adds new `stripe_orders.status` value
  `awaiting_shipping_quote`.
- `hardwareAddons.md` — finally renders the `HARDWARE_ADDONS` registry
  (already in `pricing-modules.ts`) as a configurator step:
  multi-checkbox for China, mutually-exclusive radios for NL. Closes
  Known Gap §10.7.
- `pricingModulesAudit.md` — line-by-line check of `pricing-modules.ts`
  against the PDF. Spot checks during the skill-writing pass were
  green; the audit confirms the rest and documents three escalations
  (Hemptex Qty 100 column truncation in PDF, Hemptex stitch fee
  amount, China hardware prices) for the owner.

Known Gaps §10 expanded to entries 10–14 covering each new skill plus
the SKU convention spec (`skuSetup.md`, still pending owner sign-off on
weight unit + variant storage shape). Implementation order:
unit_measurement → weightAndShipping → hardwareAddons (independent) →
cartInterceptor → pricingModulesAudit can run any time._

_Earlier 2026-06-15 — **Per-product weight measurement designed (not yet
implemented).** New skill spec at `skills/unit_measurement.md` locks the
storage + display contract: canonical integer **grams** in a new
`weight_grams` column on `skus`, `accessories`, and `custom_flag_sizes`;
dynamic display via a single `formatWeight()` helper (`< 1000 g` → "X g",
`≥ 1000 g` → "X.Y kg"). Purpose: shipping rate calculation + customer-facing
display. Owner-supplied Beach Flag weights (Feather S/M/L = 200/300/400 g)
align exactly with the Interflag NL Feather dimensions already encoded in
`src/lib/pricing-modules.ts`. Four open questions block migration — see
Known Gaps §10 + the skill file for the full checklist._

_Earlier 2026-06-12 — **Download Template tile is now live** for the
Beach Flags configurator. New client component `DownloadTemplate.tsx` replaces
the static `<div id="file-1">` tile inside the "Design Your Flag" panel; new
registry `src/lib/templates.config.ts` maps `model × material × size` → spec
+ file URLs (sized verbatim from the supplier PDFs: S=80×220, M=80×315,
L=90×430 cm — full canvas incl. the left-side elastiek sleeve). Eligibility:
Event (Feather) + CiCLO® + size in {S,M,L}; ineligible → disabled tile with
a "Select model, material and size to download your template." hint. Eligible
click opens an AI/PSD/PDF popover; pick a format → HEAD-probe then trigger a
client-side download via injected `<a download>` anchor. PDF files live at
`public/templates/feather/ciclo/{S,M,L}/`. **AI and PSD source files have NOT
been supplied yet** — all three slots point at the PDF as a placeholder
(marked `TODO` in the registry); swap them when the real assets arrive. See
§6.2.1 for details._

_Earlier 2026-06-10 — **Accessories step now lights up on first piece
added**. `Configurator.tsx` subscribes to `ACCESSORY_EVENT`
(`bf-accessory-change`) and refreshes the accordion markers on every change, so
the Add Accessories step marks complete (✓ pennant) the moment any accessory
qty > 0 and dims at zero. Fixes a stale-read bug: `summarize()` read the
`.accessory-qty` DOM text in a microtask (one React render behind), and a
card-tap selection didn't match the `onSelect` click selector at all, so the
step often never lit. The island now tracks a `Map<id, qty>` from the event
(correct across multiple accessories + deselects), falling back to the DOM count
only before any event fires._

_Earlier 2026-06-10 — **Configurator step markers redesigned**: the flat
numbered circles in the accordion headers are now **flag pennant badges** (on
brand with the open/close flag chevron). Each marker is a swallowtail pennant on
a pole drawn with two `::before`/`::after` pseudo-elements behind the digit, all
in the `.bf-step-num` CSS block in `custom-flags/[slug]/page.tsx`. States: idle =
sand pennant + neutral pole; active (open, not done) = accent-tinted pennant +
ink; complete = solid-accent pole + pennant, white ✓, subtle `scale(1.06)` raise
(motion matches the existing 0.25s ease transitions). Pseudo-elements at
`z-index:-1` keep the digit on top; ~30×28px footprint leaves the header layout
untouched. Pure CSS — `Configurator.tsx` still sets the number/✓ via
`textContent` (no JS or markup change)._

_Earlier 2026-06-10 — two changes. **(1) Checkout Order
Summary redesign**: the `/checkout` right column now uses the purple
torn-ticket panel from the configurator modal (`#5757DB`, white text,
zigzag clip-path bottom edge — same math as QuoteWidget, hoisted to module
constants in `checkout/page.tsx`). The "Items in Order" card was removed
from the left column — cart lines now render *inside* the purple panel
above the totals (item prices right-align with Subtotal/Total) via the
shared `RtbRow`/`CustomRow` components, which grew an **`onDark` prop**
(`rowTheme()` palette in `CartLineItems.tsx`) for white-on-purple
styling. "← Continue shopping" moved above the panel; the panel also
shows the item-count badge, "excl. VAT", and the 1% For The Planet
donation line + logo; the right column widened to 320–460px. The cart
drawer is unchanged (default light theme). Known nit: with many items
the sticky panel can outgrow the viewport (no internal scroll yet).
**(2) Removed configurator step locking** (owner request — second time
asked; do NOT reintroduce): the `is-locked` forward gate is gone from
`Configurator.tsx#refresh()` and the `.bf-step.is-locked` CSS in
`custom-flags/[slug]/page.tsx`. All accordion steps are freely clickable
in any order; completeness is enforced ONLY by the QuoteWidget's gated
"Next Step" button._

_Previous (2026-06-09): reworked the custom-flag configurator into a
fold-by-step **accordion** built by the `Configurator` client island: each
`data-step` section becomes an identical `.bf-step` card (heading→button +
collapsible region) inside a centered `max-width:720px` `.bf-steps` stack with
design tokens; one step open at a time with auto-advance, header value
summaries, and a flag-icon open/close indicator. Fixed the bundled Webflow
width bugs (584px enterprise/custom cards, nested option double-grid pinning
cards to 184px) so all cards share one width and option grids distribute
evenly. **Design Your Flag** moved out of the accordion to render directly
below it. Quantity preset tiers + Custom Quantity are now one mutually-exclusive
group with the custom input hidden unless selected. The QuoteWidget's **"Next
Step" button is gated** — disabled until every rendered required selection
(model/material/size/quantity/configuration) is made, with a "please select …"
message listing what's missing. **Accessories auto-match the flag quantity**
via `FLAG_QTY_EVENT` (selected accessories follow the chosen tier qty).
**Removed the flat delivery surcharge** — the per-piece prices from the PDF
modules already encode the Interflag-vs-China cost difference, so the
old `+€15` Express fee + the "Shipping" row in the modal both went away.
`deliveryPrice` stays at `0` for back-compat with the cart line schema.
Hardware add-on rendering is still pending — see Known Gaps §7._
