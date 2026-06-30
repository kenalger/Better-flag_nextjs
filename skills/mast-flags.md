# SKILL: Mast Flags (Rectangular) — Pricing Modules + Configurator

Source: owner-supplied pricing tables + configurator flow (2026-06-23).
Implements pricing + the configurator for the **Mast Flags** custom-flag
(`slug: mast-flags`), rectangular flags sized `WxH`.

> **Open questions flagged for the owner** (see "Discrepancies" at the bottom):
> the 4th Hemptex route is labelled **"India (6–8 weeks)"** in the price table
> but **"Portugal (2 months, MOQ 100)"** in the configurator flow. The two
> don't match — confirm which is correct before shipping the Hemptex Option B
> route.

---

## Pricing modules

All prices are **per-piece in EUR**, snapped to the largest qty tier ≤ requested
quantity (same rule as Beach Flags `getTierPrice`). Weight is per-piece.

### 1. CiCLO® Express — NL Production, 3–5 days

| Size (cm) | SKU | Weight | Qty 1 | Qty 5 | Qty 10 | Qty 25 | Qty 50 | Qty 100 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 20x30   | MAST-EXP-2030   | 0.02 kg | €2.78   | €2.53  | €1.81  | €1.81  | €1.34  | €1.23  |
| 30x45   | MAST-EXP-3045   | 0.03 kg | €3.96   | €3.60  | €2.88  | €2.82  | €2.16  | €1.94  |
| 60x90   | MAST-EXP-6090   | 0.08 kg | €9.89   | €8.99  | €8.30  | €6.62  | €5.82  | €5.74  |
| 100x150 | MAST-EXP-100150 | 0.20 kg | €23.58  | €21.44 | €16.93 | €15.55 | €15.26 | €15.20 |
| 150x225 | MAST-EXP-150225 | 0.45 kg | €42.47  | €38.61 | €33.47 | €33.47 | €33.18 | €33.09 |
| 200x300 | MAST-EXP-200300 | 0.80 kg | €133.85 | €64.43 | €36.32 | €36.32 | €36.32 | €36.32 |

### 2. CiCLO® China — 3 weeks

| Size (cm) | SKU | Weight | Qty 1 | Qty 5 | Qty 10 | Qty 25 | Qty 50 | Qty 100 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 20x30   | MAST-VAL-2030   | 0.137 kg | €1.84   | €1.78   | €1.64  | €1.54  | €1.44  | €1.33  |
| 30x45   | MAST-VAL-3045   | 0.146 kg | €3.06   | €2.95   | €2.72  | €2.55  | €2.38  | €2.21  |
| 60x90   | MAST-VAL-6090   | 0.195 kg | €4.86   | €4.69   | €4.33  | €4.06  | €3.79  | €3.52  |
| 100x150 | MAST-VAL-100150 | 0.310 kg | €10.57  | €10.20  | €9.40  | €8.81  | €8.22  | €7.63  |
| 150x225 | MAST-VAL-150225 | 0.535 kg | €25.49  | €24.60  | €22.66 | €21.25 | €19.83 | €18.41 |
| 200x300 | MAST-VAL-200300 | 0.850 kg | €133.85 | €112.50 | €64.43 | €54.80 | €45.56 | €36.32 |

### 3. Hemptex® Netherlands — 4 weeks

Discount ladder: Qty 5 −7%, Qty 10 −14%, Qty 25 −23%, Qty 50 −31%, Qty 100 −31%.

| Size (cm) | SKU | Weight | Qty 1 | Qty 5 | Qty 10 | Qty 25 | Qty 50 | Qty 100 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 20x30   | HEM-NL-2030   | 0.02 kg | €3.00   | €2.79   | €2.58   | €2.31   | €2.07   | €2.07   |
| 30x45   | HEM-NL-3045   | 0.03 kg | €6.74   | €6.27   | €5.80   | €5.19   | €4.65   | €4.65   |
| 60x90   | HEM-NL-6090   | 0.08 kg | €26.97  | €25.08  | €23.20  | €20.77  | €18.61  | €18.61  |
| 100x150 | HEM-NL-100150 | 0.20 kg | €74.93  | €69.68  | €64.44  | €57.70  | €51.70  | €51.70  |
| 150x225 | HEM-NL-150225 | 0.45 kg | €168.58 | €156.78 | €144.98 | €129.81 | €116.32 | €116.32 |
| 200x300 | HEM-NL-200300 | 0.80 kg | €305.70 | €284.30 | €262.90 | €235.39 | €210.93 | €210.93 |

### 4. Hemptex® India — 6–8 weeks (MOQ 100)

Only 2 sizes; quantity tiers are 100 / 200 / 500 / 1000 (no sub-100 pricing).

| Size (cm) | SKU | Qty 100 | Qty 200 | Qty 500 | Qty 1000 |
| --- | --- | --- | --- | --- | --- |
| 100x150 | HEM-IN-100150 | €27.63 | €24.60 | €21.38 | €18.51 |
| 150x225 | HEM-IN-150225 | €44.96 | €40.03 | €34.79 | €30.11 |

---

## Configurator flow

**Step 1 — Size**: 20x30, 30x45, 60x90, 100x150, 150x225, 200x300 cm.

**Step 2 — Material**:
- CiCLO® — 110 gsm, biodegradable polyester.
- Hemptex® — 140 gsm, fully natural fiber.

**Step 3 — Production & Delivery Route**:
- CiCLO® → Option A: 3–5 days (NL Express) · Option B: 3 weeks (China).
- Hemptex® → Option A: 4 weeks (Netherlands) · Option B: 2 months (Portugal,
  **MOQ 100**). *(Price table calls this route "India 6–8 weeks" — confirm.)*

**Step 4 — Quantity**: dynamic selector (1, 5, 10, 25, 50, 100+). Enterprise
tier (100+) triggers a direct-contact prompt. Custom-quantity fill-in option.

**Step 5 — Finishing**:
- Rope & Loop — all sizes.
- Clips — only 100x150 cm and above.
- Grommets — only 100x150 cm and above.

**Step 6 — Accessories**:
- Wall Mount (holder for wall).
- Flag Pole Wood (200 cm).
- Other additional rectangular accessories.

**Step 7 — Design Help**:
- Option A: "I have a file" (Download Pattern).
- Option B: "I need help" (+€75.00 design fee).

---

## Implementation notes (how it differs from Beach Flags)

- **No model/shape step.** Beach Flags has Feather/Square; Mast Flags is a
  single rectangular shape keyed only by **size** (`WxH`). The configurator for
  `mast-flags` should NOT render the "Choose Your Model" step.
- **SKU families**: `MAST-EXP-*` (CiCLO NL), `MAST-VAL-*` (CiCLO China),
  `HEM-NL-*` (Hemptex NL), `HEM-IN-*` (Hemptex India). Sizes encoded as the
  joined dimensions (`2030`, `3045`, `6090`, `100150`, `150225`, `200300`).
- **Route → module resolution** (mirror `resolveModule`):
  - `ciclo + express` → CiCLO NL (MAST-EXP)
  - `ciclo + standard` → CiCLO China (MAST-VAL)
  - `hemptex + nl` → Hemptex NL (HEM-NL)
  - `hemptex + india/portugal` → Hemptex India (HEM-IN) — MOQ 100, 2 sizes only.
- **Hemptex India qty tiers** are 100/200/500/1000 (not 1–100). The quantity
  step must switch tier sets when this route is chosen, and enforce MOQ 100 +
  size ∈ {100x150, 150x225}.
- **Finishing gating** by size: Clips + Grommets only ≥ 100x150 cm.
- **Weights** are per-piece (table column) → feed the shipping weight just like
  `BEACH_FLAG_WEIGHTS_GRAMS`. Convert kg → integer grams.
- Reuse the existing `pricing-modules.ts` + `Configurator.tsx#syncPrices()`
  machinery; gate the Mast-specific module table + (no-model) layout on
  `flag.slug === "mast-flags"`, the same pattern Beach Flags uses.

## Discrepancies to resolve with the owner

1. **Hemptex Option B: India vs Portugal.** Price table #4 = "India (6–8 weeks)";
   configurator Step 3 = "Portugal (2 months, MOQ 100)". Pick one (route label,
   lead time, and whether the HEM-IN price table applies to it).
2. **200x300 Qty 1 = €133.85** in BOTH CiCLO Express and CiCLO China — looks
   like a copy/paste artifact (Express Qty 5 drops to €64.43, China Qty 5 to
   €112.50). Confirm the €133.85 Qty-1 cells are intentional.
3. **Enterprise (100+) "direct contact prompt"** — define what triggers it and
   whether it blocks add-to-cart or just shows a notice.
