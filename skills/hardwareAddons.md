# SKILL: Render Hardware Add-on Triggers in the Configurator

## Role

Senior full-stack Next.js / React developer. Standard rules apply:

- **DO NOT destroy, rewrite, or refactor unrelated code.**
- Read [`handoff.md`](../handoff.md) §6 + §10.7, [`src/lib/pricing-modules.ts`](../src/lib/pricing-modules.ts), [`src/app/custom-flags/[slug]/page.tsx`](../src/app/custom-flags/[slug]/page.tsx), [`src/app/custom-flags/[slug]/Configurator.tsx`](../src/app/custom-flags/[slug]/Configurator.tsx), and [`src/app/custom-flags/[slug]/QuoteWidget.tsx`](../src/app/custom-flags/[slug]/QuoteWidget.tsx) before writing anything.
- Smallest possible diff. Extend, don't replace.
- If anything is ambiguous, **stop and ask**.

---

## Source document

PDF: *"Developer Implementation Document: Beach Flags & Accessories"*:

- Module 1 (China): *"Type: Flag-Only Base. Optional hardware added via checkboxes."*
- Module 2/3 (NL): page 8 "Step 6: Base Configuration" — *"Radio buttons to define the hardware foundation: Flag Only / Include Frame (+€24.95) / Complete Set (Frame + Bag) (+€38.95)"*.

The registry already exists in code:

```ts
// src/lib/pricing-modules.ts
export const HARDWARE_ADDONS: Record<ModuleKey, HardwareAddonMenu> = {
  china:       { mode: "multi",  options: [{id:"frame-china", name:"Frame", price:22.95}, {id:"bag-china", name:"Bag", price:8.50}] },
  interflagNl: { mode: "single", options: [{id:"frame-only-nl", name:"Frame Only", price:24.95}, {id:"full-set-nl", name:"Full Set (Frame + Bag)", price:38.95}] },
  hemptexNl:   { mode: "single", options: [{id:"frame-only-nl", name:"Frame Only", price:24.95}, {id:"full-set-nl", name:"Full Set (Frame + Bag)", price:38.95}] },
};
```

**The data is encoded. The UI is missing.** Handoff §10.7 marks this as Known Gap #7.

---

## Feature: render the per-module hardware menu, gate by module resolution, surface the surcharge in totals

Add a new accordion step between **Configuration** and **Accessories** called **Hardware** (or fold into Configuration — owner decides). The step:

1. Reads the currently resolved module via `resolveModule(material, deliveryId)`.
2. While the module is unresolved (no material, or CiCLO with no routing), the step is collapsed and shows a hint: *"Select material and delivery first."*
3. Once resolved, the step renders the matching `HARDWARE_ADDONS[module]` menu in the correct mode:
   - `mode: "multi"` (China) → independent checkbox cards for Frame and Bag. Either or both can be selected.
   - `mode: "single"` (NL) → mutually-exclusive radio cards for Flag Only / Frame Only / Full Set. Flag Only is the default (no surcharge, no extra option) — render explicitly so the user can click back to it after picking Frame Only or Full Set.
4. Selection broadcasts on a new `HARDWARE_EVENT` (`bf-hardware-change`) that the QuoteWidget aggregates into totals: `hardwareSurcharge = Σ selected.price × flagQuantity`.
5. The "Flag Only" virtual option for NL has `price: 0` and no `id` in the registry — render it inline in the component, not by extending `HARDWARE_ADDONS` (the registry is the source of truth for *paid* add-ons; "Flag Only" is the absence of an add-on).

---

## Decisions to lock before implementation

| Decision | Recommendation |
| --- | --- |
| Where the step sits | Between Configuration and Accessories. Owner can move. |
| Default state for NL | "Flag Only" preselected so the step is "complete" by default and doesn't block "Next Step" gating. |
| Default state for China | No checkboxes ticked. Step counts as complete because the menu is multi-select and selecting nothing is a valid answer ("Flag Only"). |
| When module changes mid-config | Reset the selection. A user who picked "Frame Only (NL)" then switched to China should NOT have "frame-only-nl" stuck in state. |
| Auto-collapse after pick | Single-mode (NL): yes — matches the existing auto-advance pattern. Multi-mode (China): no — multi-select steps never auto-advance (matches Accessories). |
| Marker = ✓ when | Single-mode: when any radio chosen. Multi-mode: when at least one box ticked OR "Flag Only" virtual default applies (i.e. always). |
| Intervlag SKU contribution | The hardware tokens (`FRAME`, `BAG`) already exist in `src/lib/intervlag-skus.ts` as `TODO(intervlag): confirm` placeholders. This skill is the consumer that finally gives them real values. |
| Cart line representation | Add a `hardware: { id, name, price }[]` field to `CustomCartItem.selections`. Cart line renders a "Hardware: Frame, Bag" row. Optional — owner decides whether to surface in the drawer or only at checkout. |
| Per-flag vs per-order surcharge | PDF says "+€24.95" per piece; multiply by flag quantity in totals. Same as Accessories auto-sync (§6 in handoff). |

---

## Architecture

### Server markup (`page.tsx`)

Add a new accordion section:

```tsx
<section data-step="hardware" data-step-title="Hardware">
  <h3>Step N — Choose Your Hardware</h3>
  <div id="bf-hardware-menu" />
  {/* Configurator client island injects the menu via React portal,
      keyed off the resolved module. */}
</section>
```

Keep it inside the `data-step` flow so the existing accordion island wraps it automatically.

### Client component (`HardwareMenu.tsx`)

New file: `src/app/custom-flags/[slug]/HardwareMenu.tsx`. Props: none (it reads from DOM data attrs like everything else in the configurator, or accepts the resolved module from a tiny context — owner's call).

Reads `(material, deliveryId)` from existing data attributes, calls `resolveModule()`, renders the matching menu. Click handlers dispatch `HARDWARE_EVENT`.

```ts
// src/app/custom-flags/[slug]/hardware-events.ts
export const HARDWARE_EVENT = "bf-hardware-change";

export type HardwareEventDetail = {
  selections: { id: string; name: string; price: number }[];
};
```

### QuoteWidget integration

In `QuoteWidget.tsx`:

1. Add `hardware: { id, name, price }[]` to the widget's local state.
2. Subscribe to `HARDWARE_EVENT` to sync state.
3. Subscribe to material/delivery changes — if the resolved module flips, reset `hardware` to `[]` (NL's "Flag Only" default is "empty array").
4. Add to the live total: `hardwareSurcharge = quantity × Σ hardware.price`.
5. Include `hardware` in the cart line `selections` object on Add-to-Cart.
6. **`hardwareSurcharge` flows into `flagsSubtotal`** (it's a per-piece flag surcharge, conceptually part of the flag price). Do NOT route through `accessoriesTotal` — accessories have their own quantity that may not match the flag quantity, but hardware is always 1×flagQty.
7. Per-unit price for Stripe metadata gets `(perFlag + configPrice + hardwarePrice)` as the unit amount.

### Configurator island

`Configurator.tsx` should:

- Treat the new `data-step="hardware"` section like any other accordion step.
- For step-marker logic, subscribe to `HARDWARE_EVENT` the same way it subscribes to `ACCESSORY_EVENT` — toggle ✓ when complete.
- "Complete" = single-mode: any radio chosen; multi-mode: always (selecting zero is valid).

### Cart line UI

Add a Hardware row to `CartLineItems.tsx#CustomRow` mirroring the Configuration row. Show comma-joined names ("Frame, Bag") with the per-piece surcharge in parens.

### Intervlag SKU

Replace the hardware-token placeholders in `src/lib/intervlag-skus.ts`:

```ts
// Today:
function hardwareTokens(/* ... */): string[] {
  // TODO(intervlag): confirm.
  return [];
}

// Become:
function hardwareTokens(selections: HardwareSelection[]): string[] {
  return selections.map((s) => s.id === "bag-china" ? "BAG" : "FRAME").sort();
}
```

Owner confirms the exact Intervlag tokens before going live — the values above are placeholders that match the existing comment in the file.

---

## Engineering checklist

- [ ] Owner confirms placement (between Configuration and Accessories) + default state (Flag Only for NL).
- [ ] Add `src/app/custom-flags/[slug]/hardware-events.ts`.
- [ ] Add `src/app/custom-flags/[slug]/HardwareMenu.tsx` with the two render modes.
- [ ] Add a `data-step="hardware"` server section in `page.tsx`.
- [ ] Update `Configurator.tsx` to subscribe to `HARDWARE_EVENT` for the step-marker ✓ toggle.
- [ ] Update `QuoteWidget.tsx`:
  - State: `hardware: HardwareSelection[]`.
  - Reset on module change.
  - Add to total math (per-flag surcharge × flag quantity, in `flagsSubtotal`).
  - Cart line `selections.hardware`.
  - Stripe metadata: `hardware_name`, `hardware_total_eur` keys per line.
- [ ] Update `CartLineItems.tsx#CustomRow` to render a "Hardware" row when present.
- [ ] Update `src/lib/intervlag-skus.ts` to populate the FINISHING tokens from the hardware selection.
- [ ] Update `handoff.md`:
  - §6 add Hardware to the configurator step list.
  - §10 close gap #7.
  - Add a dated footer entry.
- [ ] Run lint + click through the configurator on each module (China / Interflag NL / Hemptex NL) to verify menu mode switches correctly.

---

## Edge cases to test

- Switch material from CiCLO to Hemptex with a China selection active → state resets, NL menu renders.
- Switch routing from Interflag NL to Chinese Production with "Frame Only" active → state resets, China multi-menu renders.
- Add to cart with no hardware on NL → "Flag Only" is implicit; cart line shows no Hardware row.
- Add to cart with both Frame + Bag on China → cart line shows "Hardware: Frame, Bag" with per-piece surcharge `+€31.45` (`22.95 + 8.50`).
- Custom quantity (e.g. 47 flags) with Frame Only on NL → total surcharge `47 × 24.95 = €1,172.65`.

---

## Hard rules

- **The registry in `pricing-modules.ts` is the single source of price truth.** Do not hardcode €24.95 / €38.95 / €22.95 / €8.50 anywhere else.
- **Module resolution gates the menu render.** Showing "Flag Only / Frame / Full Set" on an unresolved module is a bug — wait for `resolveModule()` to return non-null.
- **Single-mode default is "Flag Only", expressed as empty `hardware: []`** — not as a registry entry.
- **Reset hardware state on module change.** Stale selections from a different module must never carry over.
- **Per-flag surcharge multiplies by flag quantity** — see how accessories handle quantity sync (`FLAG_QTY_EVENT` in §6 of handoff). Hardware does NOT track its own quantity; it always matches the flag.
- **Update `handoff.md`** in the same PR. Close Known Gap §10.7 explicitly.
- **Do NOT reintroduce step locking** — see the existing memory + handoff §6 note. Hardware is freely clickable like every other step.
