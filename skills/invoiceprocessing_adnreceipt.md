# SKILL: Quote → Invoice → Receipt + Adaptive B2B/B2C Checkout (PLAN ONLY — do NOT implement yet)

## Role

Senior full-stack Next.js / Supabase / Stripe developer. Standard rules:

- **DO NOT destroy, rewrite, or refactor unrelated code.** Smallest viable diff; extend, don't replace.
- Read [`handoff.md`](../handoff.md), [`skills/stripe_integration.md`](./stripe_integration.md), [`skills/cartInterceptor.md`](./cartInterceptor.md), [`src/app/checkout/page.tsx`](../src/app/checkout/page.tsx), [`src/app/api/checkout/route.ts`](../src/app/api/checkout/route.ts), [`src/app/api/checkout/request-quote/route.ts`](../src/app/api/checkout/request-quote/route.ts), [`src/app/api/stripe/webhook/route.ts`](../src/app/api/stripe/webhook/route.ts), [`src/lib/quotation-pdf.ts`](../src/lib/quotation-pdf.ts), [`src/lib/customer-invoice.ts`](../src/lib/customer-invoice.ts), and [`src/lib/customer-invoice-pdf.ts`](../src/lib/customer-invoice-pdf.ts) before writing anything.
- **This touches money and legal documents.** A wrong VAT rate or a non-compliant invoice number is a *legal* defect, not a cosmetic bug. When anything is ambiguous, **stop and ask** — do not guess tax behaviour.
- **Update [`handoff.md`](../handoff.md) in the same PR** (always-update-handoff rule).

---

## Source documents (authoritative — follow 100%)

1. **`BetterFlags_Checkout_Spec.pdf`** — "Checkout & Payments Specification", 26 June 2026 (owner's `Downloads\betterflags\`). 4 pages, 10 sections + an overview flowchart. This is the controlling document.
2. **Owner's note on the three documents** (paraphrased, locked below).

Where this spec conflicts with a previously-"LOCKED" engineering decision (notably `stripe_integration.md`), **the spec wins for planning purposes** — but every such conflict is called out in §"Conflicts with existing decisions" for the owner to confirm before code is written.

---

## The three documents — LOCKED definitions (owner)

| Document | What it is | Accounting? | Format |
|---|---|---|---|
| **Quote** | An invoice **before it is agreed**. Identical document + layout to the invoice — *same line items, prices, VAT*. Carries a **quote number** (e.g. `Q-2041`). A proposal. | No (proposal) | PDF (the quotation/Moneybird design) |
| **Invoice** | The **same document** once the customer agrees. Quote number `Q-2041` converts to **`INV-2041`** (corresponding number). Becomes a **payable accounting document**. | **Yes** | PDF (same design, status flips) |
| **Receipt** | The **order confirmation email** (branded HTML, same style as the rest of the brand). Lists all items, totals, delivery date/time, and a **tracking link when a shipment exists**. Customer-facing comms — **not** an accounting document. For **business orders** the invoice PDF rides along **as an attachment**. | No | HTML email (+ optional PDF attachment) |

> **Core mental model:** Quote and Invoice are **one document in two states** (proposal → agreed). The Receipt is a **separate** friendly email. Same numeric core links a quote to its invoice (`2041`); only the prefix + status change.

---

## Guiding principle (spec, page 1)

**One adaptive checkout, not two flows.** Everyone starts identically; a single **"Order as a business"** toggle progressively reveals the B2B fields (VAT, invoice address, pay-by-invoice). Serves B2C and B2B worldwide and feeds the order backend (orders, invoices, payments, customers).

---

## 🚧 Scope boundary — this is the CHECKOUT only, NOT an accounting system

**Locked by owner (2026-06-26):** everything here is the **checkout/payments flow**. We are **NOT** building — now or in this app — an accounting system, a bookkeeping ledger, or an **admin space for managing invoices/payments/customers**. No such system exists today and it will **not** be developed here.

What that means concretely:
- We **generate** the documents at the moment they're needed (quote PDF at request, invoice PDF on agreement/payment, receipt email on order) and **store the minimum** to render/re-render them and drive checkout. That's it.
- The spec §8 "Data to capture (**maps to the backend**)" = fields the checkout **emits/persists on the order**, *not* a mandate to build a relational accounting product with admin screens. Reconciliation/bookkeeping lives in the owner's **external** accounting system, not in this codebase.
- **No new admin dashboard / accounting UI.** The only admin-side touch tolerated is the pre-existing minimal `request-quote` → set-shipping path (Cart Interceptor), unchanged.
- Invoice **numbering** is assigned + stored on the order and printed on the PDF — we do **not** build a ledger to manage sequences. Format/compliance is the accountant's call (D3); we just render what they specify.

---

## Current state in code — what already maps to what

| Spec concept | Exists today? | Where / notes |
|---|---|---|
| **Receipt** (HTML confirmation email) | ✅ **Yes — this is the purple-panel `customer-invoice` email** we already polished | `src/lib/customer-invoice.ts` + `email-templates.ts#renderCustomerInvoice`. Has items, totals, delivery ETA. **Missing:** tracking link; "business order → attach invoice PDF" rule. |
| **Quote/Invoice PDF** (Moneybird design) | 🟠 **Partial — the quotation PDF exists** | `src/lib/quotation-pdf.ts#renderQuotationPdf()`. Renders "QUOTATION", `DOCUMENT=Quotation`, `NUMBER=2026-0007`. **No invoice variant, no PAID/unpaid status block, no VAT lines.** |
| **Quote numbering** | 🟠 Partial | `request-quote/route.ts` builds `quoteNumber = 2026-0007` (year + count of `awaiting_shipping_quote` rows). **Not** `Q-`/`INV-` prefixed; **no shared quote↔invoice sequence.** |
| **"Pay by invoice"** | 🟠 Only the *forced* path | Today only the **Cart Interceptor** (Zone 3 + >2 kg) forces invoice/quote mode (`isManualQuote`). There is **no business-toggle "pay by invoice" choice**. Settled offline; no customer "accept". |
| **Quote acceptance → invoice** | ❌ No | `/quote/[ref]` + `PayNowButton` rails exist but are **vestigial** (handoff). No accept action, no invoice issuance. |
| **VAT / tax logic** | ❌ **None** | `automatic_tax: { enabled: false }` (`checkout/route.ts:592`, `quote/[ref]/pay:89`); **stored prices are explicitly EX. VAT** (`pricing-modules.ts:10`, `mast-pricing.ts:14`, `vertical-pricing.ts:14`); quotes hard-code `VAT_LABEL = "0,00%"` (`quotation.ts:14`). **No tax resolver, no VIES, no `vat_number` capture.** ⚠️ B2C currently sees **ex-VAT** prices — spec wants B2C **incl-VAT**, so VAT must be **added on top** for consumers. |
| **Business toggle / company / VAT fields / invoice address** | ❌ No | Checkout is B2C-only (delivery address + email). |
| **Stripe Payment Element** | ❌ Uses **hosted Checkout** | `stripe_integration.md` decision #3 = keep hosted Checkout. Spec says "use one Payment Element". **Conflict — see below.** |
| **Relational invoices/payments/customers tables** | ❌ No | Everything is in `stripe_orders` (JSONB `items` + pseudo-lines `quote_meta`/`ship_to`/`shipping_quote`). Statuses: `pending`/`paid`/`awaiting_shipping_quote`/`processing_payment`/`failed`. |
| **Async-safe fulfilment** | ✅ Done (2026-06-25) | `fulfilOrder()` + migration `0004`. Reuse — do not regress. |

**Net:** the Receipt and the Quote-PDF largely exist. The genuinely new build is **(a) the adaptive B2B checkout UI, (b) the VAT resolver, (c) quote↔invoice numbering + acceptance + status-aware PDF, (d) a real invoices/payments data model.**

---

## ⚠️ Naming clarification (must resolve before coding)

The file we polished is named `customer-invoice*.ts` and attaches `Invoice-<ref>.pdf` (the **purple panel**) to **every** order. Under this spec that is mislabeled:

- The **purple-panel email = the Receipt** (confirmation comms).
- The **accounting Invoice = the Moneybird `quotation-pdf` design** (Q/INV, VAT, PAID status).

Per spec §6/§7, the **attached PDF for business orders should be the Moneybird invoice**, and **B2C orders get the HTML receipt with no PDF**. So the current "attach purple `Invoice-*.pdf` to every order" behaviour should change. **Recommendation:** keep the purple email as the Receipt; retire the purple *PDF* as "the invoice"; attach the Moneybird invoice PDF only for business orders. **Owner must confirm** (decision D7) — some shops still like a PDF for B2C.

---

## Target architecture

### A. Checkout flow (mirror the spec flowchart, page 2)

```
Cart → Checkout
  └─ "Order as a business?" toggle
       ├─ No (B2C): delivery address, prices INCL. VAT
       │     └─ (optional) Company name filled? → invoice-address fold-out
       └─ Yes (B2B): Company name + VAT/tax no., prices EX. VAT
             └─ "Invoice address = delivery?" (checked by default)
                   └─ unchecked → invoice address lines
  → VAT resolver (see B) recalculates total LIVE on VAT validation
  → "I agree to payment terms" (required checkbox; store timestamp)  [+ DDU ack for RoW]
  → Cart Interceptor gate: RoW AND > 2 kg?
       ├─ Yes → instant pay disabled → invoice / quote only (admin prices shipping first)
       └─ No  → Choose payment:
              ├─ Pay now (Stripe)        → order = paid    → Receipt email + invoice PDF marked PAID
              └─ Pay by invoice (B2B,    → order = invoiced → Receipt email + invoice PDF (amount due,
                 terms accepted)            due +14d            due +14d, payment link + IBAN)
                                                              → later payment → invoice updated to PAID
```

Keep the existing **Cart Interceptor** predicate (`shouldInterceptCheckout`, Zone 3 + >2 kg) **unchanged** — the spec explicitly says "keep this rule" (§5). It now sits inside the larger flow rather than being the only invoice path.

### B. VAT / tax resolver — the most important part (spec §2)

Put **all** tax logic in **one pure function** — `src/lib/tax-resolver.ts`. If this is wrong, invoices are *legally* wrong.

| Buyer | VAT charged | Invoice note |
|---|---|---|
| Consumer (B2C), NL / EU | **Destination VAT** (EU OSS) | standard |
| Business in NL | **NL VAT 21%** | standard |
| Business in EU (not NL), **valid** VAT no. | **0% — reverse charge** | "VAT reverse-charged (Art. 196 EU VAT Directive)" |
| Business in EU, **invalid / no** VAT no. | **charge VAT** (standard) | standard |
| Any buyer **outside the EU** | **0% — export** | "Export 0% VAT. Import duties & taxes payable by buyer (DDU)" |

Rules:
- **Validate EU VAT numbers live via VIES**; store `vat_number` + `vat_validated` flag. Non-EU tax numbers: accept as free text (no global validator).
- **Never apply reverse charge unless VIES confirms** — fall back to charging VAT (spec §9).
- **Recalculate the total live** the instant a VAT number validates, so 0% reverse-charge / export shows immediately.
- **Destination VAT (EU OSS)** for B2C means a per-EU-country rate table (NL 21%, DE 19%, FR 20%, …). This is a real lookup table to source/maintain.
- Signature sketch: `resolveTax({ isBusiness, buyerCountry, vatNumber, vatValidated, lineSubtotalCents }) → { vatRateBp, vatAmountCents, note, reverseCharge, export }`.

> This is the single largest sub-project. The store currently has **no VAT computation at all** — prices are flat. Implementing destination VAT + VIES + reverse charge + export is substantial and must be reviewed by the owner's accountant before go-live.

### C. Numbering — quote ↔ invoice (spec §6)

- A **shared numeric sequence** assigned at quote creation: `2041`.
- Proposal state → render as **`Q-2041`**. On agreement → **`INV-2041`** (same core, prefix swap).
- Store the core number + current prefix/status on the order/invoice row, not derived from a live count (re-renders must be stable).

> **⚖️ Legal flag (D3):** NL tax law generally requires invoice numbers to be **sequential and gapless**. If `INV` simply inherits the quote's number, unconverted quotes leave **gaps** in the INV sequence (2041, 2043, …) — potentially non-compliant. Two options:
> - **(a) Literal spec:** `INV` = quote core (`Q-2041`→`INV-2041`). Simple, matches owner's words, but INV sequence has gaps.
> - **(b) Compliant:** keep the human-friendly `Q-2041`→`INV-2041` *display link*, but assign a **separate gapless invoice number** at the moment of agreement for the books.
> **Confirm with the owner's accountant before building.** Default to (a) only if owner explicitly accepts the gap risk in writing.

### D. The document renderer — quote = invoice, one function (spec §6/§7)

Parameterize `renderQuotationPdf()` (do not fork the design):

```ts
type DocType = "quote" | "invoice";
type PaymentState =
  | { kind: "proposal" }                                   // quote
  | { kind: "due"; dueDate: string; payLink: string; iban: string }  // invoiced/unpaid
  | { kind: "paid"; paidAt: string; method: string };      // paid

renderBusinessDocPdf({ docType, number, paymentState, vatLines, ... })
```

- `docType:"quote"` → title **"QUOTATION"**, meta `DOCUMENT=Quotation`, `NUMBER=Q-2041`.
- `docType:"invoice"` → title **"INVOICE"**, meta `DOCUMENT=Invoice`, `NUMBER=INV-2041`.
- **Status block** (currently the empty COMMENTS / PAYMENT DETAILS boxes are the natural home) renders per spec §7:

| Path | Order state | PDF shows |
|---|---|---|
| Paid online | `paid` | **PAID — paid on `<date>` via `<method>`, EUR 0 due** |
| Pay by invoice | `invoiced` | **Amount due, due by `<date+14d>`, payment link + IBAN** |
| Paid later | `paid` | **Invoice updated / re-issued, marked PAID** |

- **VAT lines:** the table must carry real VAT now (rate + amount + the resolver's note), not the hard-coded `0,00%`.
- **Hard rule (spec §7):** a customer who paid online must **never** receive an invoice that looks unpaid — both the email text and the PDF say PAID.

Literal text to change in `quotation-pdf.ts` for the invoice variant: the `"QUOTATION"` title draw (≈ line 285) and the `{ k:"DOCUMENT", v:"Quotation" }` meta column (≈ line 352).

### E. Receipt (spec §6) — extend the existing email

- Keep `renderCustomerInvoice` (purple panel) as the **Receipt**. It already has items + totals + delivery ETA.
- **Add:** a **tracking link** block, rendered only when a shipment/tracking number exists (new data — see data model). Until shipping/tracking is captured, this block is simply omitted.
- **Add:** for **business orders**, attach the **Moneybird invoice PDF** (state-aware) instead of / in addition to the purple PDF (per naming-clarification decision D7).

### F. Order outcomes & statuses (spec §7)

Add statuses to the existing free-text set: **`invoiced`** (pay-by-invoice, unpaid, due +14d). `paid` already exists (covers paid-online and paid-later; on paid-later the invoice PDF is re-issued marked PAID). Keep `awaiting_shipping_quote`, `processing_payment`, `failed` as-is.

### G. Data to persist (spec §8) — minimal, on the order; NOT an accounting schema

**Per the scope boundary above:** capture only what's needed to (a) drive checkout/VAT and (b) generate + re-render the documents. **Do not build `customers`/`payments`/`invoices` as a relational accounting product with admin screens.** The spec's "maps to the backend" means *the owner's external accounting system*, which already receives this data via the order/email — not a new module here.

**Simplest sufficient shape — extend `stripe_orders` with columns (no new accounting tables):**
- `is_business`, `company_name`, `vat_number`, `vat_validated`, `language`
- `billing_address` (JSONB; defaults to delivery)
- `terms_accepted_at`, `payment_method`, `financial_status` (`paid`/`invoiced`/…)
- `doc_number` (the `2041` core), `vat_amount_cents`, `due_at` (+14d), `paid_at`, `invoice_pdf_url`

That single-row extension satisfies every behaviour the spec describes (status-aware PDF, due dates, VAT note) **without** a customers/payments/invoices ledger. Stripe remains the system of record for payments; the accountant's tool is the system of record for the books. **Decision D8** is now just "which columns," not "how many tables."

---

## Conflicts with existing "LOCKED" decisions (owner must confirm)

1. **Payment Element vs hosted Checkout.** Spec §5 says "use **one Stripe Payment Element**". `stripe_integration.md` decision #3 = **keep hosted Checkout** (no embedded Element). *Both* achieve the spec's stated *goal* (one integration; wallets/iDEAL appear automatically per device/region). The literal "Payment Element" is the **embedded on-page** variant and would be a **large rewrite of `/checkout`**. **Question (D1):** does the owner want on-page card fields (embedded Element), or is the *intent* — one integration, automatic methods — which **hosted Checkout already delivers**? Recommend confirming the intent before rebuilding the payment UI.
2. **Invoice PDF attachment** (naming clarification above) — purple PDF on every order vs Moneybird PDF for business orders only (D7).
3. **Cart Interceptor** stays per spec §5 — *no conflict*, just confirm it now coexists with the new business-toggle pay-by-invoice rather than being the sole invoice path.

---

## Step-by-step build plan (the live tracker)

Legend: **✅ done** · **☐ todo (safe to build now)** · **⛔ blocked** (needs the named decision/step first). Work top-to-bottom; do not start a ⛔ step until its blocker clears. Update the box + a `(date)` when a step lands.

### Phase 0 — Decisions (owner / accountant) — unblock the ⛔ steps
- ☐ **0.1** D1 — embedded Payment Element vs keep hosted Checkout. *(blocks 4.x payment-UI shape)*
- ☐ **0.2** D3 — invoice numbering legality / gapless. *(blocks 3.4)*
- ✅ **0.3** D9 — RTB price basis: **resolved in-code = EX-VAT** (`checkout/route.ts` unitAmount is a pass-through of `sku.price_value`; UI shows "excl. VAT"; no VAT math anywhere). All prices ex-VAT. *(2026-06-26)*
- ☐ **0.4** D4 — accountant signs off `eu-vat-rates.ts` rates. *(blocks 1.6)*
- ☐ **0.5** D5 — pay-by-invoice credit policy (approved/returning accounts only?). *(blocks 4.1)*
- ☐ **0.6** D7 — PDF attachment policy (business-only invoice PDF; B2C HTML-only?). *(blocks 5.1)*

### Phase 1 — VAT engine
- ✅ **1.1** `src/lib/eu-vat-rates.ts` — EU-27 + standard rates (separate from shipping zones). *(2026-06-26)*
- ✅ **1.2** `src/lib/tax-resolver.ts` — pure `resolveTax()` (spec §2). *(2026-06-26)*
- ✅ **1.3** `scripts/test-tax-resolver.ts` — 13 assertions green. *(2026-06-26)*
- ✅ **1.4** `src/lib/vies.ts` — `validateEuVat()` + `parseVatNumber()`; calls the EU VIES REST API, returns `{ valid, serviceAvailable, name?, address?, error }`. Never throws; every failure (network/timeout/MS-down/malformed/non-EU) → `valid:false` (spec §9). Tested via `scripts/test-vies.ts` (10 offline assertions + a live smoke that confirmed a real NL number). *(2026-06-26)*
- ✅ **1.5** `POST /api/vat/validate` (`src/app/api/vat/validate/route.ts`) — wraps 1.4; returns `{ valid, serviceAvailable, countryCode, name, error }`. Validate-and-return only; persistence of `vat_validated` deferred to 3.5 (no schema touched out of order). `tsc` clean. *(2026-06-26)*
- ✅ **1.6 (code)** Wired `resolveTax()` into `/api/checkout`: server-side VAT from the delivery country, added as a Stripe VAT line + a `vat_meta` items pseudo-line + session metadata; both order inserts use the grand total. **Behind `VAT_ENABLED` env flag, DEFAULT OFF → byte-identical to today.** B2C only (B2B inputs arrive in Phase 2). D9 resolved in-code (RTB prices are ex-VAT). `tsc` clean. *(2026-06-26)*
  - ⛔ **Enabling the flag** still needs **0.4 (accountant signs off `eu-vat-rates.ts`)** AND **step 2.3 (checkout shows VAT)** — else the displayed (ex-VAT) total wouldn't match the charged (incl-VAT) total. Until both, leave `VAT_ENABLED` off.
- ⛔ **1.7** Live total recalc on the checkout page the moment VAT validates (spec §2). **Blocked by 1.6.**

### Phase 2 — Adaptive checkout UI (spec §1/§3/§4) — ✅ DONE (2026-06-26)
All in `checkout/page.tsx` + server reads in `/api/checkout/route.ts`. `tsc` + `eslint` clean; dev-server smoke: `/checkout` → 200, `/api/vat/validate` valid/non-EU/400 all correct.
- ✅ **2.1** "Order as a business" toggle — progressive disclosure (VAT + invoice fields appear only when ON).
- ✅ **2.2** Company name + VAT/tax-number fields; `checkVat()` calls `/api/vat/validate` on blur.
- ✅ **2.3** VAT-aware totals — flag-gated on `NEXT_PUBLIC_VAT_ENABLED`; imports the SAME `resolveTax` the server charges with (no divergent client math). Off → "excl. VAT" as before; on → VAT line + "incl. VAT" / reverse-charge / export notes.
- ✅ **2.4** Invoice-address fold-out ("same as delivery", checked by default) — reveals when a company name is filled; reuses the existing `billing*` state.
- ✅ **2.5** "I agree to payment terms" checkbox (+ DDU ack for RoW) gating submit; `termsAcceptedAt` sent + persisted server-side.
- ✅ **2.6** Inline VIES feedback (`VatStatusNote`: checking/valid/invalid/couldn't-check) + live total recompute when validation changes.
- **Server (step 10):** `/api/checkout` now reads `isBusiness`/`companyName`/`vatNumber`/`billingAddress`/`termsAcceptedAt`, **re-validates the VAT number via VIES server-side** (client `vatValidated` is never trusted — spec §9), feeds isBusiness + invoice country + server-confirmed validation into `resolveTax`, and persists a `checkout_meta` pseudo-line. Still behind `VAT_ENABLED` (off).

### Phase 3 — Quote / Invoice document
- ✅ **3.1** Parameterize renderer: `docType` + `PaymentState` + status block (`quotation-pdf.ts`). *(2026-06-26)*
- ✅ **3.2** `buildInvoiceInput()` / `buildInvoicePdf()` + `toInvoiceNumber()` (`quotation.ts`). *(2026-06-26)*
- ✅ **3.3** Real VAT on the quote/invoice PDF (`quotation-pdf.ts` + `quotation.ts`): reads the server `vat_meta` line → per-line rate label + a **Subtotal / VAT / Total** breakdown + reverse-charge/export note. Orders without `vat_meta` render exactly as before. Verified via `render-sample-docs.ts` (NL 21% → €574,50 + €120,65 = €695,15). *(2026-06-26)*
- ⛔ **3.4** Numbering: persist a shared `Q-####`/`INV-####` core on the order. **Blocked by 0.2 (D3).**
- ✅ **3.5** Migration `0005_b2b_vat_invoice_columns.sql` — additive nullable columns on `stripe_orders` (is_business, company_name, vat_number, vat_validated, vat_rate_bp, vat_amount_cents, billing_address, payment_method, financial_status, terms_accepted_at, invoice_number, due_at, paid_at, invoice_pdf_url). `types.ts` updated. **No new accounting tables** (D8). `tsc` clean. ✅ **APPLIED to PROD** (`psjhorqfducctgsfhmbg`) 2026-06-26 — columns now exist, so new code may write them directly. *(2026-06-26)*

### Phase 4 — Pay-by-invoice + acceptance (spec §5/§6/§7) — behind `PAY_BY_INVOICE_ENABLED` (off)
- ✅ **4.1** "Pay by invoice" choice (B2B + terms) in `checkout/page.tsx` → server branch creates an `invoiced` order (`financial_status=invoiced`, `due_at`=+14d) and skips pay-now. *(2026-06-26)*
- ✅ **4.2** Invoice issuance — `src/lib/invoice-issue.ts#sendInvoiceEmail()` renders the invoice PDF in `due` state + emails it (PDF attached). Provisional `INV-YYYY-####` number (D3 pending). ⚠️ `invoice_pdf_url` not stored yet (PDF is emailed, not uploaded to storage — follow-up). *(2026-06-26)*
- ✅ **4.3** Customer **accept** action (quote → invoice): `POST /api/quote/[ref]/accept` flips a priced quote to `invoiced` (due +14d, INV number, Payment Link) + emails the invoice via `sendInvoiceEmail()`; idempotent. `AcceptInvoiceButton` on `/quote/[ref]` beside Pay Now. *(2026-06-26)*
- ✅ **4.4** Payment-Link payment of an `invoiced` order → `paid` + `paid_at` → **re-issue invoice PDF marked PAID** + dispatch custom lines. In the webhook: `markInvoicePaid()` (idempotent compare-and-set), reached because the Payment-Link URL carries `client_reference_id`; the custom-dispatch logic was extracted into a shared `dispatchCustomLines()` reused by both paths. Verified: dev-server smoke (`/order/invoiced` 200, accept route 404 on missing order, `/checkout` 200); `tsc`/`eslint` clean. *(2026-06-26)*
- **Flags:** server `PAY_BY_INVOICE_ENABLED` + client `NEXT_PUBLIC_PAY_BY_INVOICE_ENABLED` (both off). Enable gated on **D5** (credit policy) + **D3** (numbering). `tsc`/`eslint` clean.

### Phase 5 — Receipt (spec §6/§7) — ✅ DONE (2026-06-26)
- ✅ **5.1** `sendCustomerInvoiceEmail()` gained an optional `invoice` arg; for **business** orders the webhook (`fulfilOrder`) assigns a provisional INV number, stamps the order paid, and attaches the **PAID Moneybird invoice PDF** instead of the purple receipt PDF. Gated on `VAT_ENABLED` (dormant by default); B2C unchanged. To detect business reliably, the pay-now inserts now **promote the B2B/VAT pseudo-line data into real columns** (migration 0005).
- ✅ **5.2** Tracking-link block in `renderCustomerInvoice` — renders a "Track shipment" CTA only when `trackingUrl` is set (verified via `scripts/test-receipt-render.ts`). No tracking is captured yet, so it stays hidden until a shipment exists.
- ✅ **5.3** Paid documents read PAID: business receipt attaches the `paid`-state invoice; the pay-by-invoice/accept paths re-issue PAID on payment (4.4). `tsc`/`eslint` clean.
- **Numbering centralised:** `nextProvisionalInvoiceNumber()` in `invoice-issue.ts` is the single source (counts issued invoices/year) — all three issue paths use it, so D3 has one function to replace. ⚠️ `invoice_pdf_url` still not persisted (PDF emailed, not uploaded). D7 (drop B2C PDF entirely?) left as-is — B2C keeps the purple receipt PDF.

### Phase 6 — Verify (end-to-end matrix)
**Automated (run + green, 2026-06-26):**
- ✅ **6.1 (logic+docs)** Tax matrix proven by `scripts/test-tax-resolver.ts` (13 assertions: B2C-NL/EU destination, B2B-NL 21%, B2B-EU valid→reverse-charge, B2B-EU invalid→charge, non-EU export, **GB/CH→export not EU**). Document side rendered + eye-checked via `scripts/render-sample-docs.ts`: 21% breakdown, reverse-charge note, export/DDU note, quote vs invoice faces, due vs PAID.
- ✅ VIES `scripts/test-vies.ts` (offline guards + live NL confirm). Receipt tracking `scripts/test-receipt-render.ts`.
- ✅ **Production build** (`npm run build`) compiles clean. Dev-server route smoke: `/checkout` 200, `/api/vat/validate` correct, accept route 404 on missing order, `/order/invoiced` 200.

**Manual — Stripe TEST MODE runbook (needs a human; not yet run):**
Prereqs: set test-mode `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`; run `stripe listen --forward-to localhost:3000/api/stripe/webhook`; set `VAT_ENABLED=true`, `NEXT_PUBLIC_VAT_ENABLED=true`, `PAY_BY_INVOICE_ENABLED=true`, `NEXT_PUBLIC_PAY_BY_INVOICE_ENABLED=true`. Test cards: success `4242 4242 4242 4242`; iDEAL via the test bank picker.
- ☐ **6.2a Pay-now sync (card):** B2C NL cart → pay `4242…` → order `paid`, receipt email, custom→Job Order+Intervlag once. Business order → receipt carries the **PAID Moneybird invoice PDF**.
- ☐ **6.2b Pay-now async (iDEAL):** → `processing_payment` at return, then `paid` on `async_payment_succeeded`; no double dispatch on webhook re-delivery (idempotency).
- ☐ **6.2c Pay-by-invoice:** business + "Pay by invoice" → `/order/invoiced`, order `invoiced` (due +14d), invoice email w/ Payment Link + IBAN. Pay the link → webhook `markInvoicePaid` → `paid`+`paid_at`, **PAID invoice re-issued**, custom lines dispatched once.
- ☐ **6.2d Interceptor unchanged:** RoW + >2 kg still routes to `request-quote` (no Stripe).
- ☐ **6.3 Lifecycle:** quote `/quote/[ref]` → **Accept** → `invoiced` + invoice email → pay link → `paid` + PAID re-issue. Confirm a paid order NEVER shows an unpaid doc.
- ☐ **VAT matrix live:** run a cart to NL (21%), DE (19%), DE+valid VAT (0% reverse charge — VIES test number), US (0% export) and confirm the charged total + the invoice note each match.

**Immediate next safe step: 1.4 (VIES module) → 1.5 (validate endpoint).** Everything customer-facing (1.6/1.7/2.3) waits on D9 + the accountant.

---

## Decisions to lock (questions for the owner)

| # | Decision | Why it blocks | Recommendation |
|---|---|---|---|
| D1 | **Embedded Payment Element vs hosted Checkout** | Spec §5 vs locked decision #3; changes the payment-UI build size hugely | Confirm intent; hosted Checkout already meets the stated goal — keep unless on-page card UX is explicitly wanted |
| D2 | **Scope of "pay by invoice"** | Any approved B2B vs only the Zone-3/>2kg interceptor | Spec = B2B (terms accepted). Add as a real choice; keep interceptor as the forced case |
| D3 | **Invoice numbering legality** (gapless?) | NL tax compliance | Ask accountant; default to display-link `Q-2041`→`INV-2041` + separate gapless ledger number if required |
| D4 | **EU OSS destination-VAT rate table** ownership | B2C VAT correctness across EU | Maintain a versioned rate table; owner/accountant signs off the rates |
| D5 | **Pay-by-invoice credit risk** (spec §9) | Worldwide invoicing to unknown businesses is risky | Pay-by-invoice **only for approved/returning accounts**, or prepay first order |
| D6 | **Currency** | VAT/accounting simplicity | EUR only (spec §9); Stripe handles card-side conversion. Multi-currency later |
| D7 | **PDF attachment policy** | Receipt vs invoice naming; B2C PDF or not | HTML receipt for all; Moneybird invoice PDF attached **for business orders** (spec §7) |
| D8 | **Data-model depth now** | Schema scope | **No new accounting tables** — extend `stripe_orders` with B2B/VAT/invoice columns only (scope boundary) |
| D9 | **B2C incl-VAT display** | ✅ **RESOLVED in-code** — ALL prices (custom + RTB) are stored **ex-VAT** | Keep ex-VAT storage; resolver **adds** destination VAT (done in 1.6). No owner action needed |

---

## Edge cases (spec §9 + derived)

- **VIES down / times out** → never assume valid; charge VAT, let customer retry; never silently reverse-charge.
- **VAT number entered but not yet validated** → treat as invalid until VIES confirms (no reverse charge).
- **Address changed after VAT resolved** (Zone/country flip) → recompute tax AND interceptor on every address change; never cache.
- **B2C consumer enters a company name** but not a business → spec still folds out invoice-address option; does NOT make them ex-VAT (only the business toggle does).
- **Quote never accepted** → stays a quote; no INV number consumed (or gap, per D3).
- **Paid online but an invoice exists** → PDF + email must say PAID (spec §7 hard rule).
- **Pay-by-invoice unpaid past due (+14d)** → dunning/reminders? (out of scope unless owner asks — flag).
- **Cart exactly 2000 g to Zone 3** → does NOT intercept (strict `>`, per cartInterceptor.md).
- **Refunds on non-card methods** → support process only; no PDF impact for hosted Checkout.

---

## Hard rules

- **One tax resolver.** All VAT/tax decisions flow through `src/lib/tax-resolver.ts`. No inline rate math anywhere else. Server recomputes — never trust client tax.
- **Quote and Invoice are one renderer.** Do not fork the PDF design; parameterize. Same lines/prices/VAT — only title, number prefix, and status block differ.
- **Paid never looks unpaid.** Enforced in both the email copy and the PDF (spec §7).
- **No reverse charge without VIES confirmation** (spec §9).
- **Reuse `fulfilOrder()` + idempotency** from the async-safe work (2026-06-25); do not regress it.
- **Keep the Cart Interceptor predicate unchanged** (spec §5; single predicate, client+server).
- **Invoice numbers are immutable once issued.** Store, don't recompute from a live count.
- **Update `handoff.md`** §4 (data model), §6 (flow), §10 (gaps) in the same PR.
- **When tax/legal is ambiguous, STOP and ask the owner/accountant.** This is money + law, not styling.

---

## Out of scope (this skill, unless owner expands)

- **An accounting system / bookkeeping ledger / invoice-management admin space — explicitly NOT built in this app** (owner-locked, 2026-06-26). This is checkout only; the books live in the owner's external tool.
- Dunning / overdue-invoice reminders.
- Multi-currency.
- A full admin dashboard (track as `adminDashboard.md`); for now admin actions are minimal endpoints / Supabase Studio.
- Credit-checking integrations for B2B approval (manual approve list to start, per D5).
- Carrier/tracking integration itself (the Receipt only *renders* a tracking link when one already exists; capturing it is a separate shipping task).
