# SKILL: Design Template Download — Hemptex® Beach Flag (Sign / Square)

## Role

You are acting as a **senior Next.js / React developer** working inside an existing production codebase. You follow standard professional software engineering rules at all times:

- **DO NOT destroy, rewrite, or refactor existing code** that is unrelated to this feature. No "while I'm here" cleanups.
- Before writing any code, **read and understand the existing project structure**: the flag configurator components, state management, naming conventions, styling approach (Tailwind/CSS modules/etc.), and folder layout. Match them exactly.
- Make the **smallest possible diff** that delivers the feature. Extend, don't replace.
- Use TypeScript if the project uses TypeScript. Follow existing lint/prettier rules.
- If anything is ambiguous or you would need to modify shared/core logic, **stop and ask first** instead of guessing.
- Never delete or overwrite the user's template/spec files.

> This is the **Hemptex® Sign/Square** sibling of [`designconfig-bffeather.md`](designconfig-bffeather.md)
> and [`designconfig-hemptexfeather.md`](designconfig-hemptexfeather.md). It
> introduces the **square** model branch into the **same** `DownloadTemplate.tsx`
> component and `templates.config.ts` registry — it does **not** create a new
> component. The new work is adding `square.hemptex.{S,M,L}` to the registry,
> teaching the eligibility gate that a "square"/"sign" model is now eligible,
> and dropping the matching template assets in `public/`.

---

## Feature: "Download Template" in the Design Your Flag section

The configurator has these steps (see existing UI):

1. **Choose Your Model** → **Sign (Square)** | Event (Feather)
2. **Select Material** → **Hemptex®** | CiCLO®
3. **Delivery Routing** → hidden for Hemptex® (locks to `3 Weeks – Hemptex NL Production`)
4. **Select Size** → S | M | L

Below this is a **"Design Your Flag"** panel with a **"Download Template"** button labeled "AI, PSD, PDF formats".

### Scope for this iteration (IMPORTANT)

Implement / extend the feature **only for**:

- Model: **Sign (Square)**
- Material: **Hemptex®**
- Sizes: **S, M, L**

This is the **first square-model template** in the registry (the existing
entries are all `feather`). Add the `square.hemptex` branch and confirm the
eligibility matcher recognizes the square/sign model name. Do NOT build new UI —
the existing gate, format picker, and download wiring handle any registered
combination.

---

## Step 0 — Study the official template spec PDFs first

Before writing any feature code, **open and read these three PDFs** and study them carefully. They are the source of truth for the print template dimensions:

- `C:\Users\Ken\Downloads\betterflags\Pattern Beachflag Sign S 200x85.pdf` → Size **S**
- `C:\Users\Ken\Downloads\betterflags\Pattern Beachflag Sign M 305x85.pdf` → Size **M**
- `C:\Users\Ken\Downloads\betterflags\Pattern Beachflag Sign L 410x85.pdf` → Size **L**

### What these PDFs actually contain

These are **contour-only pattern files**, not annotated spec sheets:

- **Black line = cut line** (Dutch *snijlijn*) — the final trimmed flag shape.
- **Red line = bleed** (Dutch *afloop*) — sits just **outside** the black cut
  line; artwork must extend to the red line so no white edge shows after cutting.
- There is **no embedded dimension text, DPI, color-profile, or safe-margin
  annotation** in the files. The sizes below come from the **filenames**.

### The Sign / Square shape

- A **tall rectangle with a single rounded top-LEFT corner**. The left edge is
  straight and vertical, the bottom and right edges are straight, the top edge
  is straight, and **only the top-left corner is radiused** (a quarter-round
  sweep connecting the top edge to the left edge).
- The **pole sleeve / tunnel is on the LEFT** ("links") — it runs up the
  straight left edge into the rounded corner. That sleeve strip is **not safely
  printable**; keep critical artwork out of it.
- This is squarer/broader than the feather: all three sizes share the **same
  85 cm width**; only the height changes.

### Dimensions (from filenames — documented assumption)

Read as **height × width** (consistent with the Event/feather files and with the
flags being tall, narrow signs). All three share an 85 cm width. Document this
assumption in a code comment in the registry.

| Size | Width (cm) | Height (cm) | Source filename            |
| ---- | ---------- | ----------- | -------------------------- |
| S    | 85         | 200         | `Sign S 200x85`            |
| M    | 85         | 305         | `Sign M 305x85`            |
| L    | 85         | 410         | `Sign L 410x85`            |

⚠️ If the PDF content ever conflicts with the UI labels or filenames, **the PDF
content wins** — but since these PDFs carry no text, the filename dimensions are
the only available source. Note in the registry that bleed width, safe margin,
DPI, and color profile are **not specified in the files** and should be
confirmed with the supplier (use CMYK / 150 dpi @ 1:10 as a sensible default and
mark them `TODO: confirm`). Also record the **top-left corner radius** as a
shape note (`cornerRadiusCm: TODO: confirm`) since the square model has a
rounded corner the feather does not.

Write your findings into the existing `templates.config.ts` registry keyed by
`model → material → size`.

---

## Step 1 — Eligibility gating

The **Download Template** button is gated by the existing live-DOM eligibility
read in `DownloadTemplate.tsx`. **This is the first square model**, so confirm
(and extend if needed) the model matcher so it recognizes the square/sign model.
For this combination the button must enable only when:

1. Model contains **"square"** or **"sign"** (Sign / Square)
2. Material `data-fc-id` = **`hemptex`**
3. Size resolves to **S, M, or L**

> The existing matcher uses `toShape(modelName)` (substring `feather`/`square`).
> Verify the DB model name for the square flag actually contains "square" (or
> add a "sign" alias) so `resolveTemplate("square", "hemptex", size)` returns
> the new entry. If the model name differs, extend the matcher minimally — do
> not rewrite it.

(Delivery routing is hidden for Hemptex® and does not affect the template
artwork — do not gate on it.)

While ineligible: keep the existing disabled state (`aria-disabled`,
`cursor:not-allowed`) and the hint copy
*"Select model, material and size to download your template."* Use the
configurator's existing state/DOM read — do not introduce a new state library.

---

## Step 2 — Format selection (AI / PSD / PDF)

The existing format picker popover (AI / PSD / PDF) already handles this. When
the user picks a format, download the correct file for the current
`model + material + size + format`.

### Template file resolution

Extend the existing registry — do not create a new one:

```ts
// templates.config.ts — ADD a new top-level `square` model branch
export const templateRegistry = {
  feather: { /* …existing ciclo + hemptex… */ },
  square: {
    // NOTE: dimensions taken from supplier filenames (height × width).
    // Square model has a rounded top-left corner the feather lacks.
    // Bleed/safe-margin/DPI/color profile/corner-radius are NOT annotated in
    // the source PDFs — values below are sensible defaults. TODO: confirm.
    hemptex: {
      S: {
        widthCm: 85, heightCm: 200,
        sleeveSide: "left", sleeveWidthCm: /* TODO: confirm */ 5,
        cornerRadiusCm: /* TODO: confirm */ 10,
        bleedMm: /* TODO: confirm */ 10, safeMarginMm: /* TODO: confirm */ 20,
        dpi: 150, colorProfile: "CMYK",
        files: {
          pdf: "/templates/square/hemptex/S/BetterFlags_Square_Hemptex_S_85x200.pdf",
          ai:  "/templates/square/hemptex/S/BetterFlags_Square_Hemptex_S_85x200.ai",
          psd: "/templates/square/hemptex/S/BetterFlags_Square_Hemptex_S_85x200.psd",
        },
        downloadFilename: {
          pdf: "BetterFlags_Square_Hemptex_S_85x200.pdf",
          ai:  "BetterFlags_Square_Hemptex_S_85x200.ai",
          psd: "BetterFlags_Square_Hemptex_S_85x200.psd",
        },
      },
      M: { widthCm: 85, heightCm: 305, /* …same shape, 85x305… */ },
      L: { widthCm: 85, heightCm: 410, /* …same shape, 85x410… */ },
    },
  },
} as const;
```

- Place the actual PDFs under
  `public/templates/square/hemptex/{S,M,L}/`.
- The provided source material is the three **PDFs**. Use them as the PDF
  downloads. For **AI** and **PSD**: those files are **not yet provided** —
  wire the structure fully, point the `ai`/`psd` slots at the PDF as a
  placeholder, and mark them `TODO: replace with real .ai/.psd assets`. **Do
  not fabricate fake binary files.** Tell the user exactly which files are
  missing and where to drop them.

### Download behavior

Unchanged from the existing component: HEAD-probe the URL, then trigger a
client-side download via the injected `<a download>` anchor with the registry's
`downloadFilename`. Missing files surface the existing inline error; page state
(selections) stays untouched.

---

## Step 3 — Engineering checklist

- [ ] Read `DownloadTemplate.tsx` + `templates.config.ts` before touching anything; reuse them.
- [ ] Read and document all three Sign PDFs (contour-only — capture the rounded-top-left-corner shape + filename dimensions in the registry; mark unknown bleed/safe/DPI/profile/corner-radius as `TODO: confirm`).
- [ ] Add the new top-level `square.hemptex.{S,M,L}` branch to the registry.
- [ ] Confirm/extend the model matcher so a square/sign model name resolves to the new branch (verify the DB model name; add a minimal "sign" alias only if needed).
- [ ] Confirm the eligibility gate enables for square + `hemptex` + S/M/L (no delivery dependency — routing is hidden for Hemptex).
- [ ] Drop the three PDFs in `public/templates/square/hemptex/{S,M,L}/`; point AI/PSD slots at the PDF placeholder with a `TODO`.
- [ ] Accessible: existing `disabled`/`aria-disabled`, keyboard-navigable picker — verify still correct for this branch.
- [ ] Works on mobile widths (configurator is responsive).
- [ ] No regressions: run the dev server, click Sign → Hemptex® → each size, confirm the feather branches still work unchanged.
- [ ] Summarize: what each PDF contained (contour only), the filename dimensions used, what assets are still missing (`.ai`/`.psd`), and any assumptions (height×width reading, default bleed/DPI/corner radius).

## Hard rules (repeat)

- Focus ONLY on **Hemptex® + Sign (Square)** for this file. CiCLO® feather lives in [`designconfig-bffeather.md`](designconfig-bffeather.md); Hemptex® feather in [`designconfig-hemptexfeather.md`](designconfig-hemptexfeather.md).
- Do not redesign the configurator. Do not rename or move existing files. Do not change unrelated styles, copy, or logic.
- Extend the existing registry + component; do not create parallel copies.
- Ask before any destructive or wide-reaching change.
