# SKILL: Design Template Download — Hemptex® Beach Flag (Event / Feather)

## Role

You are acting as a **senior Next.js / React developer** working inside an existing production codebase. You follow standard professional software engineering rules at all times:

- **DO NOT destroy, rewrite, or refactor existing code** that is unrelated to this feature. No "while I'm here" cleanups.
- Before writing any code, **read and understand the existing project structure**: the flag configurator components, state management, naming conventions, styling approach (Tailwind/CSS modules/etc.), and folder layout. Match them exactly.
- Make the **smallest possible diff** that delivers the feature. Extend, don't replace.
- Use TypeScript if the project uses TypeScript. Follow existing lint/prettier rules.
- If anything is ambiguous or you would need to modify shared/core logic, **stop and ask first** instead of guessing.
- Never delete or overwrite the user's template/spec files.

> This is the **Hemptex® Event/Feather** sibling of [`designconfig-bffeather.md`](designconfig-bffeather.md)
> (which covers CiCLO® Feather). It extends the **same** `DownloadTemplate.tsx`
> component and `templates.config.ts` registry — it does **not** introduce a new
> component. The only new work is adding the `feather.hemptex.{S,M,L}` branch to
> the registry and dropping the matching template assets in `public/`.

---

## Feature: "Download Template" in the Design Your Flag section

The configurator has these steps (see existing UI):

1. **Choose Your Model** → Sign (Square) | **Event (Feather)**
2. **Select Material** → **Hemptex®** | CiCLO®
3. **Delivery Routing** → hidden for Hemptex® (locks to `3 Weeks – Hemptex NL Production`)
4. **Select Size** → S | M | L

Below this is a **"Design Your Flag"** panel with a **"Download Template"** button labeled "AI, PSD, PDF formats".

### Scope for this iteration (IMPORTANT)

Implement / extend the feature **only for**:

- Model: **Event (Feather)**
- Material: **Hemptex®**
- Sizes: **S, M, L**

The registry/component already supports `feather.ciclo`. Add the parallel
`feather.hemptex` branch. Do NOT build new UI — the existing eligibility gate,
format picker, and download wiring already handle any registered combination.

---

## Step 0 — Study the official template spec PDFs first

Before writing any feature code, **open and read these three PDFs** and study them carefully. They are the source of truth for the print template dimensions:

- `C:\Users\Ken\Downloads\betterflags\Pattern Beachflag Event S 230x60.pdf` → Size **S**
- `C:\Users\Ken\Downloads\betterflags\Pattern Beachflag Event M 330x70.pdf` → Size **M**
- `C:\Users\Ken\Downloads\betterflags\Pattern Beachflag Event L 430x70.pdf` → Size **L**

### What these PDFs actually contain

These are **contour-only pattern files**, not annotated spec sheets:

- **Black line = cut line** (Dutch *snijlijn*) — the final trimmed flag shape.
- **Red line = bleed** (Dutch *afloop*) — sits just **outside** the black cut
  line; artwork must extend to the red line so no white edge shows after cutting.
- There is **no embedded dimension text, DPI, color-profile, or safe-margin
  annotation** in the files. The sizes below come from the **filenames**.

### The Event / Feather shape

- A tall, narrow **feather swoop**: the **left edge is straight and vertical**,
  the **top sweeps up in a convex curve** from the upper-left toward the
  **top-right corner**, then the **right edge runs straight down** to a
  straight bottom edge.
- The **pole sleeve / tunnel is on the LEFT** ("links") — it runs up the
  straight left edge and over the curved top. That sleeve strip is **not
  safely printable**; keep critical artwork out of it.

### Dimensions (from filenames — documented assumption)

Feathers are tall-and-narrow, so the **larger number is height, the smaller is
width**. Document this assumption in a code comment in the registry.

| Size | Width (cm) | Height (cm) | Source filename            |
| ---- | ---------- | ----------- | -------------------------- |
| S    | 60         | 230         | `Event S 230x60`           |
| M    | 70         | 330         | `Event M 330x70`           |
| L    | 70         | 430         | `Event L 430x70`           |

⚠️ If the PDF content ever conflicts with the UI labels or filenames, **the PDF
content wins** — but since these PDFs carry no text, the filename dimensions are
the only available source. Note in the registry that bleed width, safe margin,
DPI, and color profile are **not specified in the files** and should be
confirmed with the supplier (mirror the CiCLO® feather entries' conventions as a
sensible default — e.g. CMYK, 150 dpi at 1:10 — and mark them `TODO: confirm`).

Write your findings into the existing `templates.config.ts` registry keyed by
`model → material → size`, so the data lives in code as configuration.

---

## Step 1 — Eligibility gating

The **Download Template** button is gated by the existing live-DOM eligibility
read in `DownloadTemplate.tsx`. For this combination it must enable only when:

1. Model contains **"feather"** (Event)
2. Material `data-fc-id` = **`hemptex`**
3. Size resolves to **S, M, or L**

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
// templates.config.ts — ADD the hemptex branch alongside the existing ciclo branch
export const templateRegistry = {
  feather: {
    ciclo: { /* …existing… */ },
    hemptex: {
      // NOTE: dimensions taken from supplier filenames (height × width).
      // Bleed/safe-margin/DPI/color profile are NOT annotated in the source
      // PDFs — values below mirror the CiCLO feather convention. TODO: confirm.
      S: {
        widthCm: 60, heightCm: 230,
        sleeveSide: "left", sleeveWidthCm: /* TODO: confirm */ 5,
        bleedMm: /* TODO: confirm */ 10, safeMarginMm: /* TODO: confirm */ 20,
        dpi: 150, colorProfile: "CMYK",
        files: {
          pdf: "/templates/feather/hemptex/S/BetterFlags_Feather_Hemptex_S_60x230.pdf",
          ai:  "/templates/feather/hemptex/S/BetterFlags_Feather_Hemptex_S_60x230.ai",
          psd: "/templates/feather/hemptex/S/BetterFlags_Feather_Hemptex_S_60x230.psd",
        },
        downloadFilename: {
          pdf: "BetterFlags_Feather_Hemptex_S_60x230.pdf",
          ai:  "BetterFlags_Feather_Hemptex_S_60x230.ai",
          psd: "BetterFlags_Feather_Hemptex_S_60x230.psd",
        },
      },
      M: { widthCm: 70, heightCm: 330, /* …same shape, 70x330… */ },
      L: { widthCm: 70, heightCm: 430, /* …same shape, 70x430… */ },
    },
  },
} as const;
```

- Place the actual PDFs under
  `public/templates/feather/hemptex/{S,M,L}/`.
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
- [ ] Read and document all three Event PDFs (contour-only — capture shape + filename dimensions in the registry; mark unknown bleed/safe/DPI/profile as `TODO: confirm`).
- [ ] Add the `feather.hemptex.{S,M,L}` branch to the registry (do not duplicate the component or the picker UI).
- [ ] Confirm the eligibility gate enables for feather + `hemptex` + S/M/L (no delivery dependency — routing is hidden for Hemptex).
- [ ] Drop the three PDFs in `public/templates/feather/hemptex/{S,M,L}/`; point AI/PSD slots at the PDF placeholder with a `TODO`.
- [ ] Accessible: existing `disabled`/`aria-disabled`, keyboard-navigable picker — verify still correct for this branch.
- [ ] Works on mobile widths (configurator is responsive).
- [ ] No regressions: run the dev server, click Event → Hemptex® → each size, confirm the CiCLO® feather branch still works unchanged.
- [ ] Summarize: what each PDF contained (contour only), the filename dimensions used, what assets are still missing (`.ai`/`.psd`), and any assumptions (height×width reading, default bleed/DPI).

## Hard rules (repeat)

- Focus ONLY on **Hemptex® + Event (Feather)** for this file. The CiCLO® feather work lives in [`designconfig-bffeather.md`](designconfig-bffeather.md); the Hemptex® Square work in [`designconfig-hemptexsquare.md`](designconfig-hemptexsquare.md).
- Do not redesign the configurator. Do not rename or move existing files. Do not change unrelated styles, copy, or logic.
- Extend the existing registry + component; do not create parallel copies.
- Ask before any destructive or wide-reaching change.
