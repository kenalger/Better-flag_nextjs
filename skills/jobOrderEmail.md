# SKILL: Job Order Email + Quotation Workflow Emails

## Role

Senior full-stack Next.js dev. Standard rules apply — smallest diff, no
unrelated refactors, TypeScript, stop and ask on ambiguity.

---

## Source documents

- PDF: `Better_Flags_Job_Order_V3.pdf` — production assignment template.
- PDF: `quotationform bf.pdf` — invoice/quote template (G Adventures Inc.
  reference layout).
- Implementation rolled into the existing checkout pipeline; touches the
  Stripe webhook, the Cart Interceptor request-quote endpoint, and adds
  a customer-facing quote page.

---

## Locked decisions (2026-06-16)

| # | Decision | Locked value |
| --- | --- | --- |
| 1 | **FROM address** | `contact@betterflags.eu` (owner's verified domain) |
| 2 | **Email transport** | **Resend** (`resend` npm pkg, `RESEND_API_KEY` env var). DNS verification of `betterflags.eu` happens on resend.com → Domains. If the key is unset, `sendEmail()` logs and returns ok so dev environments stay unblocked. |
| 3 | **Production recipient** | **Route-driven (2026-07-08).** Resolved per fulfillment route via `routeRecipient()` in `src/lib/fulfillment-routes.ts`: `HEMPTEX_NL_EMAIL` (R1) / `INTERVLAG_ORDER_EMAIL` (R4) / `CICLO_CN_EMAIL` (R5), each falling back to optional `PRODUCTION_EMAIL`. The old single `okapokafernado@gmail.com` catch-all was REMOVED — no hardcoded default; an unconfigured route SKIPS the send (logged). |
| 4 | **Job Order trigger** | After `checkout.session.completed` → status `paid`, AND the order contains at least one `custom` line. Pure RTB orders do not send a Job Order. |
| 5 | **PO Number** | Reuses `stripe_orders.reference` (e.g. `BF-LZ12-AB3CDE`) — no separate counter. |
| 6 | **Job Order content** | HTML body in `renderJobOrder()` — mirrors PDF field set (Production Details + Shipping & Contact Info + Line Items table + Important Production Notes). No PDF attachment in this PR. |
| 7 | **Print File Link** | Embeds the `design.url` directly from `stripe_orders.items[].design.url` (Supabase Storage public URL — uploaded via `/api/upload-design`). No Google Drive sync. |
| 8 | **Ship-To block** | Hardcoded constant in `src/app/api/stripe/webhook/route.ts#SHIP_TO` — currently mirrors the reference PDF (Dokkumervlaggencentrale / Better Flags / Dokkum NL / +31 85 2033 509 / niek@betterflags.eu). Per-route lookup deferred. |
| 9 | **Quotation form trigger** | Only when the Cart Interceptor fires (Zone 3 + cart > 2 kg). The web app renders its own quotation page at `/quote/[ref]`; same field set as `quotationform bf.pdf` but custom Better Flags UI/UX. |
| 10 | **Quotation actors** | Customer requests quote (already wired) → admin gets notified by email → admin opens `/admin/quote/[ref]`, enters EUR shipping → server flips status `awaiting_shipping_quote` → `quoted`, recomputes total, emails customer the `/quote/[ref]` link → customer Pay Now → fresh Stripe Checkout → webhook flips to `paid`. |
| 11 | **Admin auth** | `ADMIN_API_TOKEN` env var. When set, the admin POST endpoint requires it in the body or `x-admin-token` header. When unset, endpoint is open (fine for local dev, MUST be set in prod). |
| 12 | **`stripe_orders.status` values** | `pending` (created, awaiting payment), `paid`, `expired`, `failed`, `awaiting_shipping_quote`, `quoted`. Column is plain text — no enum/CHECK constraint. |

---

## File map

- `src/lib/email.ts` — Resend client wrapper (`sendEmail()`), `emailShell()`
  HTML envelope, `escapeHtml()`, `EMAIL_PALETTE`. No-op + log when
  `RESEND_API_KEY` missing.
- `src/lib/email-templates.ts` — `renderJobOrder()`, `renderQuoteRequest()`,
  `renderQuoteReady()`. Each returns `{ subject, html }`.
- `src/app/api/stripe/webhook/route.ts` — adds
  `productionRouteLabel()`, `targetDeliveryFromRoute()`,
  `finishingDescription()`, `sendJobOrderEmail()`. Calls
  `sendJobOrderEmail()` before the Intervlag dispatch loop on
  `checkout.session.completed`.
- `src/app/api/checkout/request-quote/route.ts` — after persisting the
  `awaiting_shipping_quote` row, fires `renderQuoteRequest()` email to
  `contact@betterflags.eu` with a button linking to
  `/admin/quote/[reference]`.
- `src/app/api/admin/quote/route.ts` — POST `{ reference, shippingCents }`.
  Validates auth + row status, appends a `shipping_quote` pseudo-line to
  `items`, flips status to `quoted`, recomputes `amount_total_cents`,
  emails customer via `renderQuoteReady()`.
- `src/app/admin/quote/[ref]/page.tsx` — minimal admin landing reached
  from the email button. Server-renders the cart + customer + status,
  mounts `AdminQuoteForm` client island.
- `src/app/admin/quote/[ref]/AdminQuoteForm.tsx` — single EUR input +
  Set Quote button, reads `localStorage["bf-admin-token"]` for the API
  token, calls `/api/admin/quote`, shows success/error banner.
- `src/app/quote/[ref]/page.tsx` — customer-facing quotation page
  (FROM/TO header, line items table, manual shipping row, total, Pay
  Now CTA). Three states based on `stripe_orders.status`: pending
  (shipping TBD), quoted (Pay Now visible), paid (success notice).
- `src/app/quote/[ref]/PayNowButton.tsx` — client button → POST
  `/api/quote/[ref]/pay` → redirect to Stripe.
- `src/app/api/quote/[ref]/pay/route.ts` — single-line Stripe Checkout
  Session for the quoted total. Same `client_reference_id`, so the
  existing webhook handler flips the row to `paid` on success.

---

## End-to-end flow

```
/checkout (Zone 3 + >2 kg)
  └─ Place button reads "Request Shipping Quote"
  └─ POST /api/checkout/request-quote
       ├─ INSERT stripe_orders (status=awaiting_shipping_quote, total=0)
       └─ sendEmail(contact@betterflags.eu, renderQuoteRequest)  ← admin notice
  └─ redirect /order/awaiting-quote?ref=BF-…

[time passes — admin clicks button in email]

/admin/quote/[ref]
  └─ admin types EUR amount → POST /api/admin/quote
       ├─ UPDATE stripe_orders (status=quoted, items+=shipping_quote, total+=shippingCents)
       └─ sendEmail(customer, renderQuoteReady)  ← customer notice + link

[time passes — customer clicks button in email]

/quote/[ref]
  └─ renders QUOTATION page (FROM/TO/items/manual shipping/total)
  └─ Pay Now → POST /api/quote/[ref]/pay
       └─ stripe.checkout.sessions.create (single line = total)
  └─ Stripe Checkout (hosted)
  └─ /order/success
  └─ webhook: status → paid → sendJobOrderEmail(→ route recipient env)
```

---

## Engineering checklist

- [x] Decisions 1–12 locked with owner.
- [x] `npm install resend` (^6.12.4 in package.json).
- [x] `src/lib/email.ts` + `src/lib/email-templates.ts` created.
- [x] Webhook fires `sendJobOrderEmail()` for paid orders containing custom lines.
- [x] `request-quote` endpoint sends admin notification email.
- [x] `/api/admin/quote` endpoint, `/admin/quote/[ref]` page + form.
- [x] `/quote/[ref]` page (pending / quoted / paid states), `/api/quote/[ref]/pay` endpoint.
- [ ] **Owner: add `RESEND_API_KEY`** to `.env.local` and prod env. Verify
  `betterflags.eu` domain on resend.com → Domains.
- [ ] **Owner: set `ADMIN_API_TOKEN`** in prod env. Browser console of an
  admin user runs `localStorage.setItem("bf-admin-token", "<token>")`
  once so the admin form auto-sends it.
- [ ] **Owner: confirm Zone 3 / 1–2 kg rate.** PDF I read says €23.95;
  one of the owner's pastes mentioned €25.95. Currently code uses the
  PDF value. Reopen `shipping-rates.ts` if the higher value is correct.
- [ ] Deferred: per-production-route recipient split (Hemptex vs CiCLO
  China vs CiCLO NL), Job Order PDF attachment (Puppeteer), Google
  Drive sync for design files, Hemptex Portugal route (MOQ 100), real
  T&C / DDU acceptance checkboxes.

---

## Hard rules

- **`sendEmail()` is the only path to Resend.** No direct `new Resend()`
  call sites. Centralised logging + missing-key fallback live in that
  wrapper.
- **The webhook NEVER throws.** All `sendEmail()` calls inside the
  webhook handler are wrapped in try/catch; a failed send logs and
  continues — the row is still marked paid and the Intervlag dispatch
  still runs.
- **Job Orders only ship for paid orders with at least one custom line.**
  Pure RTB orders skip the email entirely. The check is implicit:
  `customs.length === 0 → return` inside `sendJobOrderEmail`.
- **Quote page is public.** `/quote/[ref]` has no auth (reference is the
  bearer). This matches Stripe Payment Links' design — the URL is the
  secret. Do NOT add auth without owner sign-off; it would break the
  email-link flow.
- **Server-side trigger re-check.** `/api/checkout/request-quote` and
  `/api/admin/quote` BOTH re-verify their preconditions server-side. A
  hacked client cannot route a Zone-1 order into the manual queue, and a
  curl to `/api/admin/quote` for a `paid` order is rejected.
- **`amount_total_cents` is the source of truth.** Once admin sets the
  quote, the server stores `subtotal + shipping` in this column and
  every downstream consumer (`/api/quote/[ref]/pay`, the quote page
  Total) reads from it. Do NOT recompute from `items` on the pay path.
