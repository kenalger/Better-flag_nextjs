# Stripe Payment Methods — Integration Plan (PLAN ONLY, do NOT implement yet)

Reference: https://docs.stripe.com/payments

Status: **Phase 1 + Phase 2 IMPLEMENTED (2026-06-25); migration `0004` applied to
live DB.** Remaining: Phase 0 (owner — Dashboard config) and Phase 3 (test-mode
verification).

## Decisions — LOCKED (2026-06-25)

| # | Decision | Choice |
|---|---|---|
| 1 | Methods to enable | **All**: iDEAL, Bancontact, Apple/Google Pay + Link, **Klarna + SEPA** |
| 2 | Async fulfilment policy | **Hold** Intervlag dispatch + Job Order + invoice + `paid` until funds clear (`async_payment_succeeded`) |
| 3 | Integration style | **Keep hosted Checkout** (no embedded Payment Element) |
| 4 | Cart Interceptor (Zone 3 + >2 kg) | **Unchanged** — payment-method expansion does NOT touch the offline quote flow (option A, §5) |
| 5 | `processing_payment` status + `intervlag_orders.reference` uniqueness | **Approved** (free-text status, no CHECK; uniqueness migration to add) |
| 6 | SEPA Direct Debit on custom orders | **Excluded** — SEPA allowed for pure-RTB carts only; never offered when the cart contains any custom-flag line |

All sub-decisions resolved. Plan is fully locked pending owner "go" to implement.

---

## 0. TL;DR

We are **already** integrated with Stripe and already using **automatic
(dynamic) payment methods**. Both Checkout Sessions are created with
`mode: "payment"` and **no `payment_method_types`** array, which means Stripe
Checkout renders whatever payment methods are enabled in the **Dashboard**,
filtered by buyer country + EUR + amount.

Therefore "what to integrate" is mostly:
1. A **Dashboard toggle** decision (enable iDEAL / Bancontact / wallets / etc.) —
   **zero code**.
2. **One real engineering problem** that comes free with EU methods:
   several of them (iDEAL, SEPA Direct Debit, Bancontact, Klarna, SOFORT) are
   **delayed-notification ("async") payment methods** — the money is **not
   confirmed at the moment the buyer returns to the success page**. Our current
   webhook treats `checkout.session.completed` as "paid" and immediately
   **dispatches the order to Intervlag + emails the Job Order**. For async
   methods that dispatch can fire **before funds clear** → we could send a
   custom flag to production for an order that later fails. This is the part
   that actually needs careful design, not the dashboard switches.

---

## 1. Current state (verified in code, 2026-06-25)

| Fact | Location | Implication |
|---|---|---|
| `mode: "payment"`, no `payment_method_types` | `src/app/api/checkout/route.ts:556` | Already dynamic payment methods — methods are dashboard-controlled |
| Same pattern in quote-pay | `src/app/api/quote/[ref]/pay/route.ts:71` | Vestigial route; treat as out of scope (see §7) |
| Currency = EUR | both routes | EU methods (iDEAL/Bancontact/SEPA) require EUR — already satisfied |
| `automatic_tax: { enabled: false }` | both routes | B2B shifted-tax; unchanged by this work |
| `shipping_address_collection` omitted; address pre-filled on a Stripe **Customer** | `:561` + Decision #2 | No re-collection on Stripe side; unaffected |
| Webhook flips `paid` on `checkout.session.completed`, then dispatches Intervlag + Job Order | `src/app/api/stripe/webhook/route.ts` | **The async-settlement risk lives here** |
| Success page backstop: if `session.payment_status === "paid"` flip row to paid | `src/app/order/success/page.tsx:31` | For async methods this is `unpaid`/`processing` at return — needs a "processing" state |
| Cart Interceptor disables "instant payment gateways" (Apple/Google Pay/Cards) for Zone 3 + >2 kg | `src/app/checkout/page.tsx`, PDF | Need to decide which NEW methods count as "instant" and get disabled in this mode |

**Net:** the happy path for *synchronous* methods (cards, wallets) needs no code.
The work is making *asynchronous* methods safe.

---

## 2. Goal

Let buyers pay with the methods that actually convert in our markets (NL default,
20 EU + US/CA, EUR, B2B-leaning), **without** dispatching custom orders to
production before payment is confirmed, and **without** regressing the existing
card flow, the Cart Interceptor, or the customer-invoice / Job Order emails.

---

## 3. Payment methods — proposed scope

Prioritised for *this* store (NL-first, EUR, higher-ticket custom + RTB):

| Method | Type | Settlement | Market fit | Proposed |
|---|---|---|---|---|
| Cards (Visa/MC/Amex) | Card | Instant | Universal | ✅ keep (already on) |
| **iDEAL** | Bank redirect | **Async** | #1 in NL (our default) | 🔴 add |
| **Bancontact** | Bank redirect | **Async** | #1 in BE | 🟠 add |
| **Apple Pay / Google Pay** | Wallet | Instant | All; needed for the Interceptor "instant" story | 🟠 add |
| **Link** (Stripe) | Wallet | Instant | Faster repeat checkout | 🟡 consider (free, on by default) |
| **Klarna** | BNPL | **Async** | DE/NL/Nordics, higher ticket | 🟡 consider |
| **SEPA Direct Debit** | Bank debit | **Async (slow, days)** | B2B EU | ✅ add — **RTB-only** (excluded when cart has any custom line, Decision #6) |
| SOFORT / giropay | Bank redirect | Async | DE (legacy) | 🟢 optional |

### 3.1 How SEPA is excluded per-order (implementation note)

Hosted Checkout has **no "exclude one method"** parameter — when
`payment_method_types` is omitted you get the full automatic/dashboard set
(which would include SEPA). So the exclusion is done by **conditionally setting
`payment_method_types` explicitly only for custom-containing carts**:

- **Pure RTB cart** → keep `payment_method_types` **omitted** (fully automatic /
  dashboard-controlled, SEPA included). No behaviour change vs today except more
  methods light up.
- **Cart with ≥1 custom line** (`hasCustom`, already computed in
  `/api/checkout/route.ts`) → set `payment_method_types` to the **explicit list
  minus SEPA**, e.g. `["card", "ideal", "bancontact", "klarna", "link"]`.
  - Note: **Apple Pay / Google Pay are surfaced under `"card"`** — they are NOT
    separate `payment_method_types` entries, so they remain available in this
    explicit list.
  - Trade-off accepted: for custom orders the method list is **code-controlled**,
    not dashboard-controlled. Keep the explicit array in one shared constant so
    enabling a new method later is a one-line change. (If a method is enabled in
    the Dashboard but missing from this array, it won't show on custom orders —
    documented gotcha.)

**Bank transfer / invoice for heavy international orders is already handled
offline** by the Cart Interceptor quote flow (Quotation PDF + IBAN). We are NOT
adding a Stripe method for that path.

---

## 4. The core problem: async / delayed-notification methods

### 4.1 Why it matters
With cards/wallets, `checkout.session.completed` arrives with
`payment_status: "paid"` — funds are captured. With iDEAL/Bancontact/SEPA/Klarna,
`checkout.session.completed` can arrive with `payment_status` =
`"unpaid"` or `"processing"`, and the **real** confirmation comes later via:
- `checkout.session.async_payment_succeeded`, or
- `checkout.session.async_payment_failed`.

Our webhook currently does, on `checkout.session.completed`:
1. set status `paid`
2. send customer invoice (every order)
3. if `has_custom`: send Job Order email **and dispatch each line to Intervlag**.

If we enable async methods *without changing this*, a custom order can be sent to
**production + invoiced as paid** while the payment is still pending — and might
later fail. That is the bug to prevent.

### 4.2 Proposed fix (design, not yet built)
Gate the "paid side effects" on **confirmed funds**, not on session completion:

- On `checkout.session.completed`:
  - If `payment_status === "paid"` → run the existing paid path (unchanged).
  - Else (`unpaid` / `processing`) → set a new status
    **`processing_payment`**, send **no** invoice, dispatch **nothing** to
    Intervlag. Optionally email the customer a "payment processing" notice.
- **New handler** `checkout.session.async_payment_succeeded` → run the *same*
  paid path (invoice + Job Order + Intervlag). Refactor the current
  `completed` body into a shared `fulfilOrder(session)` function so both events
  call one code path (no duplication).
- **New handler** `checkout.session.async_payment_failed` → set status
  `failed`, optionally notify the customer.

### 4.3 Idempotency (now mandatory, was already a known gap §10.5)
Because fulfilment can now be triggered by **two** events (`completed` for
sync, `async_payment_succeeded` for async) AND Stripe retries webhooks, we
**must** guard against double-dispatch:
- Only run `fulfilOrder` if the row is not already `paid` (compare-and-set on
  status), and/or
- Add a uniqueness constraint on `intervlag_orders.reference` (the `<ref>-<idx>`
  shape is already unique) so a duplicate insert is rejected rather than
  producing a second Intervlag dispatch.

This closes the long-standing idempotency gap as a *required* part of this work,
not a nice-to-have.

### 4.4 Success page
`/order/success` currently shows "paid" and clears the cart. For async methods
the session at return time is `processing`. Plan:
- Read `payment_status`; if `paid` → current behaviour.
- If `processing`/`unpaid` → show a **"Payment processing — we'll email you when
  it's confirmed"** state, still clear the cart (the order exists), do **not**
  claim the order is complete.

---

## 5. Cart Interceptor interaction (Zone 3 + >2 kg)

The PDF rule disables "instant payment gateways (Apple Pay / Google Pay / Cards)"
and forces the offline quote flow for Zone 3 + >2 kg. We must decide how the new
methods behave in that mode. Two clean options:

- **A (simplest, recommended):** the Interceptor still routes the *whole order*
  to the offline `request-quote` flow for Zone 3 + >2 kg, regardless of payment
  method. Adding methods does NOT change the Interceptor — it never reaches
  Stripe in that case. (Today this is already true; nothing to do.)
- **B:** allow some async EU methods (e.g. iDEAL) in the Zone-3/heavy case as an
  "invoice-like" payment. More work, more edge cases, probably unnecessary.

Proposed: **A** — leave the Interceptor exactly as-is. The payment-method
expansion only affects *standard* (non-intercepted) checkout.

---

## 6. Integration approach: keep hosted Checkout

Stripe offers hosted **Checkout**, **Payment Links**, and embedded **Payment
Element**. We are on **hosted Checkout** and it already supports every method
above with dynamic ordering. Recommendation: **stay on hosted Checkout.**
- No new client-side card/Element code, PCI scope stays minimal, Stripe handles
  method-specific UI (iDEAL bank picker, Klarna flow, wallet sheets).
- Switching to embedded Payment Element would be a large rewrite of `/checkout`
  for marginal benefit (on-site card fields) and is explicitly **out of scope**
  unless the owner wants on-page payment UX.

---

## 7. Out of scope (this plan)

- Embedded Payment Element / on-site card capture (keep hosted Checkout).
- The vestigial `/api/quote/[ref]/pay` route (quote flow is settled offline;
  the route is unreachable — don't invest, but if we touch the webhook
  fulfilment refactor it inherits the fix for free).
- Multi-currency (EUR only).
- Subscriptions / saved cards / `SetupIntent` (one-off orders only).
- The Cart Interceptor offline flow (unchanged — see §5A).
- Legal/DDU checkboxes (tracked separately, Known Gap §10.13).

---

## 8. Phased plan (once decisions are locked)

**Phase 0 — Dashboard (owner, no code)**
- Enable chosen methods in Stripe Dashboard → Payment methods (test + live).
- Register the production domain for **Apple Pay**.
- Confirm EUR is the only presentment currency.

**Phase 1 — Make fulfilment async-safe (the real work) — ✅ DONE (2026-06-25)**
- ✅ Conditionally set `payment_method_types` in `/api/checkout/route.ts`: omit
  for pure-RTB carts (automatic), explicit-minus-SEPA list for `hasCustom` carts
  (Decision #6 / §3.1) — constant `CUSTOM_ORDER_PAYMENT_METHODS`.
- ✅ Refactored the webhook `checkout.session.completed` body into
  `fulfilOrder(supabase, session, reference, request)`.
- ✅ Branch `completed` on `payment_status` (paid/no_payment_required → fulfil;
  unpaid → `processing_payment`, no side effects).
- ✅ Added `async_payment_succeeded` (→ fulfil). `async_payment_failed` was
  already handled (→ failed).
- ✅ Idempotency guard: atomic compare-and-set on status in `fulfilOrder()` +
  `intervlag_orders.reference` UNIQUE index (migration `0004`) + dispatch upsert
  with `ignoreDuplicates`.
- ⚠️ **Deploy ordering:** migration `0004` MUST be applied before this code goes
  live, or the Intervlag upsert's `onConflict` throws.
- ☐ `tsc`/`eslint` clean. NOT yet runtime-tested in Stripe test mode (Phase 3).

**Phase 2 — Success/return UX — ✅ DONE (2026-06-25)**
- ✅ `/order/success` handles `processing`/`unpaid` with a distinct amber
  "Payment processing" state (⏳, "we'll email you once it clears", "Order
  total:" not "Total charged:"); sync paid returns unchanged. Cart still cleared.
- ☐ Optional (not built): customer "payment received, processing" email on the
  processing branch — deferred unless owner wants it.

**Phase 3 — Verify**
- Stripe test-mode runs for: card (sync), iDEAL (async success), iDEAL (async
  fail), Bancontact, Klarna if enabled. Use Stripe's test payment-method
  simulators.
- Confirm: async-success dispatches Intervlag exactly once; async-fail dispatches
  nothing; duplicate webhook delivery dispatches nothing twice; RTB-only async
  order sends invoice but no Job Order; Cart Interceptor still intercepts Zone 3
  + >2 kg unchanged.

---

## 9. Decisions — resolved

All decisions are locked — see the "Decisions — LOCKED" table at the top
(including #6: SEPA excluded from custom orders). Nothing blocking remains;
implementation starts on owner "go".

---

## 10. Risks / notes

- **Refunds:** non-card methods refund differently (iDEAL/Bancontact refund as a
  SEPA credit transfer; some are slower / partial-only). No code impact for
  hosted Checkout, but support process should know.
- **SEPA Direct Debit** can take **days** to confirm and can fail/charge back
  later. Per Decision #6 it is **excluded from custom-flag orders** (RTB-only),
  bounding the long `processing_payment` window to stock items we can ship from
  inventory — never to a production dispatch.
- **Klarna** is BNPL — Stripe fronts the money, but it's still an async method;
  the §4 design covers it.
- **Apple Pay** will silently not appear if the domain isn't registered — verify
  in Phase 0, not in QA.
- Adding methods does not change pricing, weight, shipping, or VAT logic.
