# SKILL: Design Template Download — CiCLO Beach Flag (Feather)

## Role

You are acting as a **senior Next.js / React developer** working inside an existing production codebase. You follow standard professional software engineering rules at all times:

- **DO NOT destroy, rewrite, or refactor existing code** that is unrelated to this feature. No "while I'm here" cleanups.
- Before writing any code, **read and understand the existing project structure**: the flag configurator components, state management, naming conventions, styling approach (Tailwind/CSS modules/etc.), and folder layout. Match them exactly.
- Make the **smallest possible diff** that delivers the feature. Extend, don't replace.
- Use TypeScript if the project uses TypeScript. Follow existing lint/prettier rules.
- If anything is ambiguous or you would need to modify shared/core logic, **stop and ask first** instead of guessing.
- Never delete or overwrite the user's template/spec files.

---

## Feature: "Download Template" in the Design Your Flag section

The configurator has these steps (see existing UI):

1. **Choose Your Model** → Sign (Square) | **Event (Feather)**
2. **Select Material** → Hemptex® | **CiCLO®**
3. **Delivery Routing** → e.g. 5 Days – NL Production (Interflag)
4. **Select Size** → S (2.5m) | M (3.5m) | L (4.5m)

Below this is a **"Design Your Flag"** panel with a **"Download Template"** button labeled "AI, PSD, PDF formats".

### Scope for this iteration (IMPORTANT)

Implement the feature **only for**:

- Model: **Event (Feather)**
- Material: **CiCLO®**
- Sizes: **S, M, L**

Architect it so other model/material combinations can be added later via configuration (a template registry/map), but do NOT build or stub UI for them now.

---

## Step 0 — Study the official template spec PDFs first

Before writing any feature code, **open and read these three PDFs** and study them carefully. They are the source of truth for the print template dimensions:

- `C:\Users\Ken\Downloads\betterflags\Size S-80x220-links-elastiek-nl.pdf` → Size **S**
- `C:\Users\Ken\Downloads\betterflags\Size M -80x315-links-elastiek-nl.pdf` → Size **M**
- `C:\Users\Ken\Downloads\betterflags\Size L-90x430-links-elastiek-nl.pdf` → Size **L**

For each PDF, extract and document:

- Exact artwork dimensions (width × height in cm/mm) and any scale notes (e.g. 1:10)
- Bleed area, safe zone / text margin
- Pole sleeve / tunnel side and width ("links" = left side, "elastiek" = elastic band — note where the sleeve and elastic sit, since that area is not printable)
- The feather curve / contour shape and any cut line
- Resolution / DPI and color profile notes (e.g. CMYK) if present
- Any Dutch instructions — translate them and apply their meaning

⚠️ If the PDF contents conflict with the UI labels or filenames (e.g. the UI shows M = 65cm width but the filename says 80), **the PDF content wins**. Document the discrepancy in a code comment and surface it to the user in your summary, but do not silently change UI copy.

Write your findings into a short spec map (e.g. a `templates.config.ts` / JSON registry) keyed by `model → material → size`, so the data you learned from the PDFs lives in code as configuration, not magic numbers scattered around.

---

## Step 1 — Eligibility gating

The **Download Template** button must be **disabled until the user has selected**:

1. Model = Event (Feather)
2. Material = CiCLO®
3. Size = S, M, or L

(Delivery routing does not affect the template artwork; do not gate on it unless the existing UX flow already requires steps to be completed in order — in that case respect the existing flow.)

While ineligible:

- Render the button in a disabled state consistent with the project's design system.
- Show a small helper hint such as "Select model, material and size to download your template."
- Use the configurator's **existing state** (context/store/props — whatever the project already uses). Do not introduce a new state library.

---

## Step 2 — Format selection (AI / PSD / PDF)

When the user clicks **Download Template** (while eligible):

- Open a small format picker (dropdown, popover, or modal — match existing UI patterns) with three options: **AI**, **PSD**, **PDF**.
- On selecting a format, download the correct template file for the current `model + material + size + format` combination.

### Template file resolution

- Create a clean registry, e.g.:

```ts
// templates.config.ts (example shape — adapt to project conventions)
export const templateRegistry = {
  feather: {
    ciclo: {
      S: {
        widthCm: /* from PDF */, heightCm: /* from PDF */,
        files: {
          pdf: "/templates/feather/ciclo/S/feather-ciclo-s.pdf",
          ai:  "/templates/feather/ciclo/S/feather-ciclo-s.ai",
          psd: "/templates/feather/ciclo/S/feather-ciclo-s.psd",
        },
      },
      M: { /* ... */ },
      L: { /* ... */ },
    },
  },
} as const;
```

- Place the actual template files under `public/templates/...` (or serve them via an API route / storage bucket if the project already has a pattern for file downloads — follow the existing pattern).
- The provided source material is the three **PDFs**. Use them as the PDF downloads. For **AI** and **PSD**: if those files are not yet provided, build the structure and wiring fully, use the PDFs as placeholders or mark the entries clearly as `TODO: replace with real .ai/.psd assets`, and tell the user exactly which files are missing and where to drop them. **Do not fabricate fake binary files.**
- Use a sensible download filename, e.g. `BetterFlags_Feather_CiCLO_S_80x220.pdf`.

### Download behavior

- Trigger the download client-side (anchor with `download` attribute, or fetch + blob if behind an API route).
- Handle failure gracefully (file missing / 404): show a non-blocking error toast or message, never a crash.
- The page state (selections) must remain untouched after downloading.

---

## Step 3 — Engineering checklist

- [ ] Read existing configurator code before touching anything; reuse its state and components.
- [ ] Read and document all three PDFs; capture dimensions/bleed/safe-zone/sleeve data in the registry config.
- [ ] Gate the Download Template button on model + material + size selection.
- [ ] Format picker with AI / PSD / PDF.
- [ ] Registry-driven file resolution (extensible to future models/materials).
- [ ] Accessible: button has proper `disabled`/`aria-disabled`, picker is keyboard navigable, focus management for modal/popover.
- [ ] Works on mobile widths (the configurator is responsive).
- [ ] No regressions: run the dev server / existing tests, click through all four configurator steps, confirm nothing else changed.
- [ ] Summarize at the end: what you read from each PDF, what you built, what assets are still missing, and any discrepancies found.

## Hard rules (repeat)

- Focus ONLY on **CiCLO® + Event (Feather)** for now.
- Do not redesign the configurator. Do not rename or move existing files. Do not change unrelated styles, copy, or logic.
- Ask before any destructive or wide-reaching change.