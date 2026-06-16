/**
 * Print-template registry for the configurator's "Download Template" tile.
 *
 * Source of truth = the official template PDFs in
 * `betterflags/Size {S,M,L}-…-links-elastiek-nl.pdf`. Each PDF carries the
 * exact artwork canvas (snijlijn = cut line, afloop = bleed, veilige marge =
 * safe margin) and the pole-sleeve "elastiek" band on the LEFT edge.
 *
 * Discrepancy note (kept here for posterity):
 *   The PDF filenames declare the *full printed canvas* width including the
 *   elastiek sleeve allowance — S=80, M=80, L=90 cm — while
 *   `pricing-modules.ts` advertises the *visible flag* width (e.g. Interflag
 *   NL feather small = 60 × 240 cm). The two are not in conflict: pricing
 *   describes what the customer sees flying, the template describes what the
 *   printer needs on canvas. We surface PDF dimensions in the download
 *   filename so design files match the print spec, not the marketing copy.
 *
 * Scope: ships Event (Feather) × CiCLO®, Event (Feather) × Hemptex®, and
 * Sign (Square) × Hemptex®. The structure is extensible to other
 * model/material combinations by adding sibling keys.
 *
 * Hemptex® source PDFs (`betterflags/Pattern Beachflag {Event,Sign} {S,M,L} …`)
 * are CONTOUR-ONLY pattern files: black = cut line (snijlijn), red = bleed
 * (afloop, just outside the cut). They carry NO embedded dimension text, DPI,
 * color profile, or safe-margin annotation, so:
 *   - widthCm/heightCm are read from the filenames as height × width
 *     (feathers/signs are tall & narrow). e.g. "Event S 230x60" = 230 tall × 60 wide.
 *   - bleed / safe margin / sleeve width / DPI / color profile / corner radius
 *     are NOT in the files. The values below mirror the CiCLO® feather
 *     convention as sensible defaults and are marked TODO: confirm w/ supplier.
 */

export type TemplateFormat = "pdf" | "ai" | "psd";

export type TemplateSpec = {
  /** Artwork canvas width in cm (includes elastiek sleeve allowance). */
  widthCm: number;
  /** Artwork canvas height in cm. */
  heightCm: number;
  /** Pole sleeve / elastic band side ("links" in the source PDFs). */
  sleeveSide: "left" | "right";
  /** Width of the elastic sleeve band, in cm. From PDF measurements. */
  sleeveWidthCm: number;
  /**
   * Radius of the rounded top corner, in cm. Only the Square/Sign model has
   * one (its top-left corner is radiused); feathers omit this. TODO: confirm
   * the exact radius with the supplier — the source PDFs carry no measurement.
   */
  cornerRadiusCm?: number;
  /** Bleed area outside the cut line, in mm. Standard for sublimation. */
  bleedMm: number;
  /** Safe text/logo margin inside the cut line, in mm. From "veilige marge". */
  safeMarginMm: number;
  /** Recommended raster resolution at 1:1 scale, in DPI. */
  dpi: number;
  /** Color profile expected on submission. */
  colorProfile: "CMYK" | "RGB";
  /** Files available for download — one URL per supported format. */
  files: Partial<Record<TemplateFormat, string>>;
  /** Filename presented to the customer in the download dialog. */
  downloadFilename: Partial<Record<TemplateFormat, string>>;
};

type ModelKey = "feather" | "square";
type MaterialKey = "ciclo" | "hemptex";
type SizeKey = "S" | "M" | "L";

export type TemplateRegistry = Partial<
  Record<ModelKey, Partial<Record<MaterialKey, Partial<Record<SizeKey, TemplateSpec>>>>>
>;

// AI and PSD assets have not yet been provided by the print supplier. The
// PDF download is wired up against the official template; selecting AI / PSD
// in the picker falls back to the PDF until those files arrive.
// TODO: drop true `.ai` and `.psd` files into the same folder and switch the
// `files.ai` / `files.psd` entries below to point at them.
export const templateRegistry: TemplateRegistry = {
  feather: {
    ciclo: {
      S: {
        widthCm: 80,
        heightCm: 220,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/feather/ciclo/S/BetterFlags_Feather_CiCLO_S_80x220.pdf",
          ai: "/templates/feather/ciclo/S/BetterFlags_Feather_CiCLO_S_80x220.pdf",
          psd: "/templates/feather/ciclo/S/BetterFlags_Feather_CiCLO_S_80x220.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Feather_CiCLO_S_80x220.pdf",
          ai: "BetterFlags_Feather_CiCLO_S_80x220.pdf",
          psd: "BetterFlags_Feather_CiCLO_S_80x220.pdf",
        },
      },
      M: {
        widthCm: 80,
        heightCm: 315,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/feather/ciclo/M/BetterFlags_Feather_CiCLO_M_80x315.pdf",
          ai: "/templates/feather/ciclo/M/BetterFlags_Feather_CiCLO_M_80x315.pdf",
          psd: "/templates/feather/ciclo/M/BetterFlags_Feather_CiCLO_M_80x315.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Feather_CiCLO_M_80x315.pdf",
          ai: "BetterFlags_Feather_CiCLO_M_80x315.pdf",
          psd: "BetterFlags_Feather_CiCLO_M_80x315.pdf",
        },
      },
      L: {
        widthCm: 90,
        heightCm: 430,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/feather/ciclo/L/BetterFlags_Feather_CiCLO_L_90x430.pdf",
          ai: "/templates/feather/ciclo/L/BetterFlags_Feather_CiCLO_L_90x430.pdf",
          psd: "/templates/feather/ciclo/L/BetterFlags_Feather_CiCLO_L_90x430.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Feather_CiCLO_L_90x430.pdf",
          ai: "BetterFlags_Feather_CiCLO_L_90x430.pdf",
          psd: "BetterFlags_Feather_CiCLO_L_90x430.pdf",
        },
      },
    },
    // Event / Feather × Hemptex®. Dimensions from filenames (height × width):
    // S = 230×60, M = 330×70, L = 430×70. Bleed/safe/sleeve/DPI = defaults
    // mirrored from the CiCLO feather entries — TODO: confirm w/ supplier.
    hemptex: {
      S: {
        widthCm: 60,
        heightCm: 230,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/feather/hemptex/S/BetterFlags_Feather_Hemptex_S_60x230.pdf",
          ai: "/templates/feather/hemptex/S/BetterFlags_Feather_Hemptex_S_60x230.pdf",
          psd: "/templates/feather/hemptex/S/BetterFlags_Feather_Hemptex_S_60x230.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Feather_Hemptex_S_60x230.pdf",
          ai: "BetterFlags_Feather_Hemptex_S_60x230.pdf",
          psd: "BetterFlags_Feather_Hemptex_S_60x230.pdf",
        },
      },
      M: {
        widthCm: 70,
        heightCm: 330,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/feather/hemptex/M/BetterFlags_Feather_Hemptex_M_70x330.pdf",
          ai: "/templates/feather/hemptex/M/BetterFlags_Feather_Hemptex_M_70x330.pdf",
          psd: "/templates/feather/hemptex/M/BetterFlags_Feather_Hemptex_M_70x330.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Feather_Hemptex_M_70x330.pdf",
          ai: "BetterFlags_Feather_Hemptex_M_70x330.pdf",
          psd: "BetterFlags_Feather_Hemptex_M_70x330.pdf",
        },
      },
      L: {
        widthCm: 70,
        heightCm: 430,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/feather/hemptex/L/BetterFlags_Feather_Hemptex_L_70x430.pdf",
          ai: "/templates/feather/hemptex/L/BetterFlags_Feather_Hemptex_L_70x430.pdf",
          psd: "/templates/feather/hemptex/L/BetterFlags_Feather_Hemptex_L_70x430.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Feather_Hemptex_L_70x430.pdf",
          ai: "BetterFlags_Feather_Hemptex_L_70x430.pdf",
          psd: "BetterFlags_Feather_Hemptex_L_70x430.pdf",
        },
      },
    },
  },
  // Sign / Square × Hemptex® — the first square-model templates. All three
  // sizes share an 85 cm width; only height changes. Shape = rectangle with a
  // rounded top-left corner (cornerRadiusCm). Dimensions from filenames
  // (height × width): S = 200×85, M = 305×85, L = 410×85. Bleed/safe/sleeve/
  // corner/DPI = sensible defaults — TODO: confirm w/ supplier.
  square: {
    hemptex: {
      S: {
        widthCm: 85,
        heightCm: 200,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        cornerRadiusCm: 10,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/square/hemptex/S/BetterFlags_Square_Hemptex_S_85x200.pdf",
          ai: "/templates/square/hemptex/S/BetterFlags_Square_Hemptex_S_85x200.pdf",
          psd: "/templates/square/hemptex/S/BetterFlags_Square_Hemptex_S_85x200.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Square_Hemptex_S_85x200.pdf",
          ai: "BetterFlags_Square_Hemptex_S_85x200.pdf",
          psd: "BetterFlags_Square_Hemptex_S_85x200.pdf",
        },
      },
      M: {
        widthCm: 85,
        heightCm: 305,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        cornerRadiusCm: 10,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/square/hemptex/M/BetterFlags_Square_Hemptex_M_85x305.pdf",
          ai: "/templates/square/hemptex/M/BetterFlags_Square_Hemptex_M_85x305.pdf",
          psd: "/templates/square/hemptex/M/BetterFlags_Square_Hemptex_M_85x305.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Square_Hemptex_M_85x305.pdf",
          ai: "BetterFlags_Square_Hemptex_M_85x305.pdf",
          psd: "BetterFlags_Square_Hemptex_M_85x305.pdf",
        },
      },
      L: {
        widthCm: 85,
        heightCm: 410,
        sleeveSide: "left",
        sleeveWidthCm: 6,
        cornerRadiusCm: 10,
        bleedMm: 10,
        safeMarginMm: 30,
        dpi: 150,
        colorProfile: "CMYK",
        files: {
          pdf: "/templates/square/hemptex/L/BetterFlags_Square_Hemptex_L_85x410.pdf",
          ai: "/templates/square/hemptex/L/BetterFlags_Square_Hemptex_L_85x410.pdf",
          psd: "/templates/square/hemptex/L/BetterFlags_Square_Hemptex_L_85x410.pdf",
        },
        downloadFilename: {
          pdf: "BetterFlags_Square_Hemptex_L_85x410.pdf",
          ai: "BetterFlags_Square_Hemptex_L_85x410.pdf",
          psd: "BetterFlags_Square_Hemptex_L_85x410.pdf",
        },
      },
    },
  },
};

/** Resolve a model + material + size triple to its template spec, if any. */
export function resolveTemplate(
  model: ModelKey | null,
  material: MaterialKey | null,
  size: SizeKey | null,
): TemplateSpec | null {
  if (!model || !material || !size) return null;
  return templateRegistry[model]?.[material]?.[size] ?? null;
}

/** Coerce a configurator size selection (name + sub-label) to S/M/L. */
export function toTemplateSize(
  sizeName: string | null | undefined,
  miniLabel?: string | null,
  ordinalIndex?: number,
): SizeKey | null {
  const candidates = [sizeName, miniLabel].filter(Boolean) as string[];
  for (const raw of candidates) {
    const n = raw.toLowerCase();
    if (n.includes("small") || /\bs\b/.test(n)) return "S";
    if (n.includes("medium") || /\bm\b/.test(n)) return "M";
    if (n.includes("large") || /\bl\b/.test(n)) return "L";
  }
  if (ordinalIndex === 0) return "S";
  if (ordinalIndex === 1) return "M";
  if (ordinalIndex === 2) return "L";
  return null;
}

/** Coerce a configurator model selection name to the registry key. */
export function toTemplateModel(modelName: string | null | undefined): ModelKey | null {
  if (!modelName) return null;
  const n = modelName.toLowerCase();
  if (n.includes("feather") || n.includes("event")) return "feather";
  // The Square model is labelled "Sign (Square)" in the catalog — match either word.
  if (n.includes("square") || n.includes("sign")) return "square";
  return null;
}

/** Coerce a material `data-fc-id` to the registry key. */
export function toTemplateMaterial(materialId: string | null | undefined): MaterialKey | null {
  if (materialId === "ciclo") return "ciclo";
  if (materialId === "hemptex") return "hemptex";
  return null;
}
