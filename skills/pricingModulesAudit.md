# SKILL: Audit `pricing-modules.ts` Against the Source PDF

## Role

Senior developer doing a careful, read-mostly cross-check. Standard rules apply:

- **DO NOT destroy, rewrite, or refactor unrelated code.**
- Read [`src/lib/pricing-modules.ts`](../src/lib/pricing-modules.ts) and the source PDF.
- Smallest possible diff: fix only confirmed drift. Anything ambiguous → document, do NOT change.
- If a number in the code disagrees with the PDF and you can't tell which is canonical, **stop and ask the owner**.

---

## Source document

PDF: *"Developer Implementation Document: Beach Flags & Accessories"* — pages 1–8 (Modules 1–4 + configurator flow). Page references below are to that document.

---

## Goal

Confirm that every constant in `src/lib/pricing-modules.ts` matches the PDF. If anything has drifted, document the deltas in the order listed below and bring them in-line with the PDF (which is the canonical source). **No structural refactoring, no consumer changes — just data fixes and code comments.**

---

## Checklist (run top to bottom)

### Module 1 — CiCLO® Made in China

PDF page 1–2. Lead time: 3 weeks. "Flag-Only Base. Optional hardware added via checkboxes."

- [ ] **Feather Small** prices (`PRICE_MODULES.china.feather.small`): expected `{1: 13.88, 5: 13.11, 10: 12.34, 25: 11.57, 50: 10.79, 100: 10.02}`. Dimensions `60 × 220 cm`.
- [ ] **Feather Medium** (`.medium`): `{1: 20.50, 5: 19.36, 10: 18.22, 25: 17.09, 50: 15.95, 100: 14.81}`. Dimensions `70 × 315 cm`.
- [ ] **Feather Large** (`.large`): `{1: 31.43, 5: 29.68, 10: 27.94, 25: 26.19, 50: 24.44, 100: 22.70}`. Dimensions `80 × 430 cm`.
- [ ] **Square Small** (`PRICE_MODULES.china.square.small`): `{1: 11.99, 5: 11.32, 10: 10.66, 25: 9.99, 50: 9.32, 100: 8.66}`. Dimensions `75 × 150 cm`.
- [ ] **Square Medium**: `{1: 17.95, 5: 16.95, 10: 15.95, 25: 14.96, 50: 13.96, 100: 12.96}`. Dimensions `75 × 240 cm`.
- [ ] **Square Large**: `{1: 24.17, 5: 22.83, 10: 21.49, 25: 20.15, 50: 18.80, 100: 17.46}`. Dimensions `75 × 340 cm`.

### Module 2 — Interflag NL (CiCLO® Made in NL)

PDF page 3–4. Lead time: 5 working days. "Uses separate domestic hardware pricing."

- [ ] **Feather Small** (`PRICE_MODULES.interflagNl.feather.small`): `{1: 13.82, 5: 13.30, 10: 12.78, 25: 12.26, 50: 11.75, 100: 11.23}`. Dimensions `60 × 240 cm`.
- [ ] **Feather Medium**: `{1: 22.85, 5: 21.99, 10: 21.13, 25: 20.27, 50: 19.42, 100: 18.56}`. Dimensions `70 × 340 cm`.
- [ ] **Feather Large**: `{1: 31.49, 5: 30.31, 10: 29.13, 25: 27.95, 50: 26.76, 100: 25.58}`. Dimensions `80 × 410 cm`.
- [ ] **Square Small**: `{1: 12.10, 5: 11.65, 10: 11.19, 25: 10.74, 50: 10.28, 100: 9.83}`. Dimensions `70 × 180 cm`.
- [ ] **Square Medium**: `{1: 17.47, 5: 16.82, 10: 16.16, 25: 15.51, 50: 14.85, 100: 14.20}`. Dimensions `70 × 260 cm`.
- [ ] **Square Large**: `{1: 24.86, 5: 23.93, 10: 23.00, 25: 22.06, 50: 21.13, 100: 20.20}`. Dimensions `70 × 370 cm`.

### Module 3 — Hemptex® NL

PDF page 5–6. Lead time: 3 weeks. "Uses separate domestic hardware pricing."

- [ ] **Feather Small** (`PRICE_MODULES.hemptexNl.feather.small`): `{1: 71.93, 5: 66.89, 10: 61.86, 25: 55.38, 50: 49.63, 100: ?}`. Dimensions `60 × 240 cm`.
- [ ] **Feather Medium**: `{1: 118.88, 5: 110.56, 10: 102.24, 25: 91.54, 50: 82.03, 100: ?}`. Dimensions `70 × 340 cm`.
- [ ] **Feather Large**: `{1: 163.84, 5: 152.37, 10: 140.90, 25: 126.15, 50: 113.05, 100: ?}`. Dimensions `80 × 410 cm`.
- [ ] **Square Small**: `{1: 62.94, 5: 58.53, 10: 54.13, 25: 48.46, 50: 43.43, 100: ?}`. Dimensions `70 × 180 cm`.
- [ ] **Square Medium**: `{1: 90.91, 5: 84.55, 10: 78.18, 25: 70.00, 50: 62.73, 100: ?}`. Dimensions `70 × 260 cm`.
- [ ] **Square Large**: `{1: 129.37, 5: 120.31, 10: 111.26, 25: 99.62, 50: 89.27, 100: ?}`. Dimensions `70 × 370 cm`.

> **Open question (PDF column truncated).** The Hemptex table's Qty-100 column is cut off in the source document around the right margin (the text extraction shows only the first character of the value). The code currently sets `Qty 100 = Qty 50` for every Hemptex row, on the documented assumption "no further discount past 50" (code comment in `pricing-modules.ts:51`). **Get the actual numbers from the owner before changing anything.** If they confirm the 50/100 equality, leave the code as-is and replace the code comment with "Owner confirmed Qty 100 = Qty 50, YYYY-MM-DD".

### Module 4 — Standalone accessories

PDF page 7. Cross-check `MODULE_4_ACCESSORIES` against the table:

- [ ] `ACC-BASE-BLK` — Black Cross Base — €27.00
- [ ] `ACC-BASE-MET` — Metal Cross Base — €28.00
- [ ] `ACC-PLATE-5` — Base Plate 5kg — €31.00
- [ ] `ACC-PLATE-15` — Base Plate 15kg — €70.00
- [ ] `ACC-PARA-BLK` — Parasol Base Black — €33.00
- [ ] `ACC-PARA-WHT` — Parasol Base White — €40.00
- [ ] `ACC-SPIKE` — Ground Spike — €11.00
- [ ] `ACC-SCREW` — Ground Screw — €14.00
- [ ] `ACC-BAG-GRY` — Water Bag Grey — €7.00
- [ ] `ACC-BAG-BLK` — Water Bag Black — €8.00
- [ ] `ACC-ROTOR` — Rotator — €8.00

Expected count: **11**. If the file has more or fewer, that's drift.

> **Naming caveat.** The current Beach Flag custom-flag page renders the DB `accessories` list as the base UI and *overrides* prices by matching name to the PDF list (handoff §6.2). After this audit confirms the registry is correct, the rendering logic does not need to change — but be aware that DB names must match the PDF names (after case + whitespace normalisation) for the override to apply.

### Hardware add-ons

PDF page 8 ("Step 6: Base Configuration"). Cross-check `HARDWARE_ADDONS`:

- [ ] **China** (`HARDWARE_ADDONS.china`): `mode: "multi"`. Options: `Frame €22.95` + `Bag €8.50`. **NOTE:** the PDF says Module 1 hardware is "added via checkboxes" but doesn't quote the China prices anywhere I can find. The €22.95 / €8.50 numbers come from a prior owner spec (handoff §10.7). **Confirm with owner before going live.**
- [ ] **Interflag NL** (`HARDWARE_ADDONS.interflagNl`): `mode: "single"`. Options: `Frame Only €24.95` + `Full Set (Frame + Bag) €38.95`. PDF page 8 confirms.
- [ ] **Hemptex NL** (`HARDWARE_ADDONS.hemptexNl`): same as Interflag NL (PDF "NL uses separate domestic hardware pricing" implies both NL modules share the menu).

### Stitch fee (Hemptex)

- [ ] `STITCH_FEE_HEMPTEX` is currently `0`. PDF page 1: *"NEVER add a stitching fee to any CiCLO® orders... It applies only to Hemptex."* — but the PDF never quotes the actual rate. **Open question for the owner.** Until they provide a value, leave at 0 with a clearer code comment explaining why.

### `resolveModule()` mapping

PDF page 8, Step 3 (Delivery Routing):

- [ ] CiCLO® + "5 Days Speed" → `interflagNl`. Code maps `deliveryId === "express"` → `interflagNl`. The semantic match is correct; the string "express" is a UI artifact, document this in the function header so a future reader doesn't think Interflag is the literal Stripe Express checkout.
- [ ] CiCLO® + "3 Weeks Speed" → `china`. Code maps `deliveryId === "standard"` → `china`. Same comment.
- [ ] Hemptex® → `hemptexNl` regardless of routing. PDF: "Skip Step 3 and route straight to Step 4." Code does this. Confirm the configurator UI matches (it does, per handoff §6).

### Design Help fee

PDF page 9: *"Design Help (+€75.00) (Adds flat €75 fee to total order matrix)."*

- [ ] The €75 value should be encoded as a constant — `DESIGN_SERVICE_FEE = 75` — and not duplicated in the QuoteWidget. Audit whether this lives in `pricing-modules.ts` already; if not, add it here as a one-line export. (Out of scope to refactor the widget today — just expose the constant.)

### Quantity tiers

PDF tables use columns Qty 1 / 5 / 10 / 25 / 50 / 100.

- [ ] `QUANTITY_TIERS = [1, 5, 10, 25, 50, 100]` — matches.

### Configurator step order

PDF page 8:
1. Model → 2. Material → 3. Delivery (CiCLO only) → 4. Size → 5. Quantity → 6. Base Configuration → 7. Extra Accessories → 8. Design Helpers.

- [ ] Confirm `page.tsx` renders these in this order. The current implementation per handoff §6.0 puts Configuration (PDF Step 6, hardware) but doesn't render the hardware UI yet (handoff §10.7 / see [`hardwareAddons.md`](./hardwareAddons.md)).

---

## What this skill is NOT

- Not a refactor.
- Not a place to add new features (weight, shipping, interceptor, hardware UI — those are separate skills).
- Not a place to drop unrelated cleanups.

The PR should be small. If you find structural drift (e.g. a different table shape, missing keys), **stop and escalate** instead of restructuring as a side-effect.

---

## Output

For each checklist line, the PR should:

- Tick the box (and ship the fix) if the code disagrees with the PDF.
- Add a code comment citing the PDF section if the code is correct but ambiguous.
- Open a question in `handoff.md` §10 if the PDF itself is ambiguous (the Hemptex Qty 100 column, the Hemptex stitch fee, the China hardware prices).

When done, update [`handoff.md`](../handoff.md):

- §4/§6 — note any data fixes (with the date).
- §10 — close any items this skill resolves; add new items for anything escalated.
- Footer — dated entry.

---

## Hard rules

- **PDF wins.** If the code disagrees, change the code, not the PDF interpretation.
- **No structural refactors.** Object shapes, function signatures, exports — untouched.
- **Open questions get documented, not guessed.** Hemptex Qty 100, Hemptex stitch fee, China hardware prices are all things you escalate, not invent.
- **Single PR scope.** This audit is one PR. Do not bundle with the unit_measurement / weight / shipping / interceptor / hardware skills.
- **Update `handoff.md`** in the same PR.
