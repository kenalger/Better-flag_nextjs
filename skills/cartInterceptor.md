# SKILL: Cart Interceptor — Zone 3 + Over 2 kg = Invoice-Only Mode

## Role

Senior full-stack Next.js / Supabase developer. Standard rules apply:

- **DO NOT destroy, rewrite, or refactor unrelated code.**
- Read [`handoff.md`](../handoff.md), [`src/app/api/checkout/route.ts`](../src/app/api/checkout/route.ts), [`src/app/api/stripe/webhook/route.ts`](../src/app/api/stripe/webhook/route.ts), and [`src/app/checkout/page.tsx`](../src/app/checkout/page.tsx) before writing anything.
- Smallest possible diff. Extend, don't replace.
- If anything is ambiguous, **stop and ask**.

Depends on: [`unit_measurement.md`](./unit_measurement.md) (weight column shipping) and [`weightAndShipping.md`](./weightAndShipping.md) (zone classifier + rate matrix). Both must be in place before this can ship.

---

## Source document

PDF: *"Developer Implementation Document: Beach Flags & Accessories"*, page 9–10:

> **Cart Interceptor Logic:**
> - Trigger Condition 1: Zone 3 (Rest of World).
> - Trigger Condition 2: Total calculated weight > 2.0 kg.
> - System Action (both match): block all "Instant Payment" gateways (Apple Pay, Google Pay, Credit Cards).
> - Forced Mode: lock checkout into "Invoice Payment / Request Quote Only".
> - Customer Notification: international + over 2 kg → manual quote, custom invoice sent by team.
>
> **Standard Operation:** Zone 1/2 OR Zone 3 under 2 kg → instant payment methods remain fully active.
>
> **Admin Workflow:**
> 1. Order submitted → Status: "Awaiting Shipping Quote".
> 2. Admin inputs manual shipping cost in dashboard.
> 3. System updates total + triggers email to customer with payment link.

---

## Feature: lock the checkout when shipping cannot be priced automatically

When the customer's cart triggers the interceptor:

1. The on-page Place Order button switches to **"Request Shipping Quote"**.
2. Stripe Checkout is **not** invoked. Instead, a new server endpoint creates a `stripe_orders` row with `status: "awaiting_shipping_quote"` (or a new status — see decision below) and emails the operations team.
3. The customer sees a banner explaining why instant payment is unavailable + DDU compliance copy (page 10).
4. The cart is cleared client-side after submission, the same way Stripe success does.
5. An admin dashboard view lets ops staff input the shipping cost, which triggers a templated email to the customer containing a Stripe **Payment Link** for the now-complete total.
6. When the customer pays the link, the existing Stripe webhook flips the order to `paid` and dispatches custom-flag lines to Intervlag exactly as the standard flow does today.

---

## Decisions to lock before implementation

| Decision | Recommendation |
| --- | --- |
| New `stripe_orders.status` value | Add **`awaiting_shipping_quote`** to the existing enum (`pending`/`paid`/`expired`/`failed`). Don't repurpose `pending` — the semantics are different. |
| Admin notification channel | Email to a `OPS_NOTIFICATION_EMAIL` env var. Optional: also write to a `notifications` table / Slack webhook. Owner decides. |
| Where is the admin dashboard? | New `/admin/orders` route, password-protected via an env-var bearer or Supabase auth. Out of scope for this skill — track as a separate `adminDashboard.md` skill. **For now**: ops staff can edit `stripe_orders` directly in the Supabase Studio UI and a small `/api/admin/finalize-order` endpoint triggers the customer email + Payment Link. |
| Customer payment link | Use [Stripe Payment Links](https://docs.stripe.com/payment-links) created on the fly via the API. Carries the same `client_reference_id` as the original `stripe_orders` row so the webhook still matches. |
| Should accessories-only carts ever hit the interceptor? | Yes — the rule is weight + zone, not product type. Confirm with owner. |
| Threshold (2.0 kg) | Encode as a constant `INVOICE_ONLY_GRAMS_THRESHOLD = 2000` (or `_KG = 2.0`) in `src/lib/shipping-rates.ts`. Single source. |
| Zones that trigger | Only Zone 3 per the PDF. Zone 1/2 never intercept regardless of weight. |
| Mandatory checkboxes | PDF page 10 requires a B2B tax-shifted T&Cs checkbox and (for Zone 3) a DDU acknowledgement checkbox. Render both; gate submit on them. |

---

## Architecture

### Trigger predicate

```ts
// src/lib/cart-interceptor.ts
import { quoteShipping } from "./shipping-rates";
import type { ShippingZone } from "./shipping-zones";

export const INVOICE_ONLY_GRAMS_THRESHOLD = 2000;

export function shouldInterceptCheckout(
  totalGrams: number,
  zone: ShippingZone,
): boolean {
  return zone === 3 && totalGrams > INVOICE_ONLY_GRAMS_THRESHOLD;
}
```

The condition is intentionally a single function so the on-page UI and the `/api/checkout` gate use the exact same logic.

### Checkout page changes (`src/app/checkout/page.tsx`)

- After computing `totalGrams` + `zone` (from [`weightAndShipping.md`](./weightAndShipping.md)), call `shouldInterceptCheckout()`.
- If true:
  - Replace the Stripe-style Place Order button with **"Request Shipping Quote"**.
  - Render a banner above the purple panel:
    > **International shipment over 2 kg.** Shipping costs for orders going outside the EU must be calculated manually. We'll email you a quote within 1 business day and a secure payment link for the full order.
  - Render the DDU compliance checkbox (page 10): *"I understand that international shipping rates cover freight only. Import duties, local taxes, and customs clearance fees are the responsibility of the buyer (DDU - Duty Unpaid)."*
  - Render the B2B mandatory terms checkbox: *"I agree to the standard terms of purchase and B2B shifted tax criteria."*
  - Gate submit on both checkboxes + valid email + valid address.
- If false: existing Stripe flow (no change).

### New API route

```
POST /api/checkout/request-quote
Body: { items, customerEmail, address, acknowledgedDdu: true, acknowledgedTerms: true }
```

1. Server validates `shouldInterceptCheckout()` on the recomputed totals — never trust the client.
2. Insert `stripe_orders` row:
   - `status: "awaiting_shipping_quote"` (new enum value).
   - `reference`: same `BF-...` format used today.
   - `items`: cart snapshot (same shape as the standard path).
   - `amount_total_cents`: subtotal **without shipping** (shipping unknown until admin sets it).
   - `customer_email`, address fields filled.
   - `stripe_session_id` and `stripe_payment_intent_id` stay null until later.
3. Send an email to `OPS_NOTIFICATION_EMAIL` with the order reference, customer details, weight, and a link to the row.
4. Send an acknowledgement email to the customer.
5. Return `{ reference }` — the page redirects to `/order/awaiting-quote?ref=...`, a new server page that confirms the request.

### Admin finalize flow

```
POST /api/admin/finalize-order
Headers: Authorization: Bearer <ADMIN_BEARER_TOKEN>
Body: { reference, shippingCostCents }
```

1. Authenticate (bearer check; rotate via env var).
2. Look up the order; verify `status === "awaiting_shipping_quote"`.
3. Create a Stripe **Payment Link** for the new total (subtotal + shipping). Set `metadata.bf_reference = reference` so the existing webhook matches.
4. Update `stripe_orders`:
   - `amount_total_cents` updated.
   - `status` stays `awaiting_shipping_quote` until paid (webhook flips to `paid` on success).
5. Email the customer with the Payment Link.

### Webhook (`src/app/api/stripe/webhook/route.ts`)

- On `checkout.session.completed` AND on `payment_link.payment_succeeded` (verify exact event name in Stripe docs), match by `client_reference_id` OR `metadata.bf_reference`, flip to `paid`, and run the same Intervlag dispatch as today.
- If the order has `metadata.has_custom === "1"`, dispatch — same logic as the standard flow.

### Schema migration

```sql
ALTER TYPE stripe_order_status ADD VALUE IF NOT EXISTS 'awaiting_shipping_quote';
-- If status is stored as text not enum, no change needed at the type level —
-- but document the new value in handoff.md §4 and in shop.ts types.

ALTER TABLE stripe_orders
  ADD COLUMN ops_notes text,                       -- admin scratchpad
  ADD COLUMN shipping_cost_cents integer DEFAULT 0,
  ADD COLUMN payment_link_url text;
```

Existing rows: backfill `shipping_cost_cents` from existing totals as 0.

---

## Engineering checklist

- [ ] Owner confirms decisions table above (status value, ops email, threshold semantics).
- [ ] Add `src/lib/cart-interceptor.ts` with `shouldInterceptCheckout()` + `INVOICE_ONLY_GRAMS_THRESHOLD`.
- [ ] Migration: new `stripe_orders.status` value + `ops_notes` + `shipping_cost_cents` + `payment_link_url` columns. Regenerate types.
- [ ] Add `/api/checkout/request-quote/route.ts`.
- [ ] Add `/api/admin/finalize-order/route.ts` (bearer-auth).
- [ ] Add `/order/awaiting-quote/page.tsx` confirmation page.
- [ ] Update `/checkout/page.tsx`:
  - Banner + button copy switch when intercepted.
  - DDU + B2B terms checkboxes, gated.
  - Server call to `/api/checkout/request-quote` instead of `/api/checkout`.
- [ ] Update `/api/stripe/webhook/route.ts` to handle Payment Link completion in addition to checkout sessions.
- [ ] Email templates (one to ops, one customer ack, one final payment link). Decide transport — SES, Resend, SendGrid, etc. Owner picks.
- [ ] Add `OPS_NOTIFICATION_EMAIL` + `ADMIN_BEARER_TOKEN` to `.env.local` + README.
- [ ] Update `handoff.md` §4 (new status + columns), §6 (new flow), §10 (drop the open items this closes).
- [ ] Add a new entry to `README.md`'s architecture flow.

---

## Edge cases to test

- Cart at exactly 2000 g going to Zone 3 → **does NOT intercept** (strict `>`, per PDF "exceeds 2.0 kg"). Document this — easy to mis-read as `>=`.
- Cart at 2001 g → intercepts.
- Cart has only accessories (no flag) → still subject to weight/zone rules.
- Customer changes address from Zone 1 to Zone 3 after totals are computed → recompute on every address change. Don't cache.
- Cart is empty → no intercept, no Stripe call, no quote request. Existing empty-state copy.
- Payment Link expires before customer pays → admin can regenerate (`/api/admin/finalize-order` is idempotent on reference).
- Webhook receives the Payment Link event before the `stripe_orders.status` flip from `awaiting_shipping_quote` → safe; webhook only flips to `paid` and trusts the existing row.

---

## Hard rules

- **Single predicate.** `shouldInterceptCheckout()` is called both client and server. No divergent copies.
- **Server-side recomputation.** `/api/checkout/request-quote` recomputes `totalGrams` + `zone` from the posted address before any insert.
- **Status `awaiting_shipping_quote` never becomes `paid` without a webhook event.** Don't add a button in the admin dashboard that flips status directly.
- **DDU + B2B checkboxes are required.** Server validates, not just the UI.
- **Idempotent admin finalize.** Calling `/api/admin/finalize-order` twice for the same reference returns the existing Payment Link URL — don't create a second one.
- **Update `handoff.md` in the same PR** — per the always-update-handoff rule.
- **Do not implement the broader admin dashboard here.** Track that as a separate `adminDashboard.md` skill.
