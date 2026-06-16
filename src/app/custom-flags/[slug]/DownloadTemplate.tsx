"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  resolveTemplate,
  toTemplateMaterial,
  toTemplateModel,
  toTemplateSize,
  type TemplateFormat,
  type TemplateSpec,
} from "@/lib/templates.config";

/**
 * "Download Template" tile inside the "Design Your Flag" panel.
 *
 * Reads the customer's current configurator selections (model, material,
 * size) from the existing `.model-option.selected` / `.material-option
 * .selected` / `.spec-option.selected` DOM nodes — the same selectors the
 * QuoteWidget watches — so we don't introduce a new state library.
 *
 * Eligibility (registry-driven — see templates.config.ts):
 *   Feather × CiCLO®   · S | M | L
 *   Feather × Hemptex® · S | M | L
 *   Square  × Hemptex® · S | M | L
 * Any combination present in the registry resolves to a spec; everything else
 * leaves the tile in its incomplete/unsupported state.
 *
 * When eligible, clicking opens a small format picker. Picking a format
 * triggers a client-side download against the file URL in the registry.
 *
 * Ineligible: the tile stays the same fixed size and remains clickable —
 * clicking surfaces a message naming exactly which selection(s) are still
 * required (model / material / size), rather than being inert/disabled.
 */

type Selections = {
  model: string | null;
  materialId: string | null;
  /** Display name of the selected material ("CiCLO®" / "Hemptex®"). */
  materialName: string | null;
  sizeName: string | null;
  sizeMini: string | null;
  sizeOrdinal: number;
  /** True when any size tile is selected (even if it doesn't resolve to S/M/L). */
  sizeSelected: boolean;
};

/** "model, material and size" — Oxford-style join for the hint message. */
function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function readSelections(): Selections {
  if (typeof document === "undefined") {
    return {
      model: null,
      materialId: null,
      materialName: null,
      sizeName: null,
      sizeMini: null,
      sizeOrdinal: -1,
      sizeSelected: false,
    };
  }
  // Model = a .model-option that's selected but NOT the material card variant
  // (material options reuse the model-option class for layout — see page.tsx).
  const modelEl = Array.from(
    document.querySelectorAll<HTMLElement>(".model-option.selected"),
  ).find((el) => !el.classList.contains("material-option"));
  const materialEl = document.querySelector<HTMLElement>(
    ".material-option.selected",
  );
  const sizeEl = document.querySelector<HTMLElement>(".spec-option.selected");
  const sizes = Array.from(
    document.querySelectorAll<HTMLElement>(".spec-option"),
  );
  return {
    model: modelEl?.getAttribute("data-fc-name") ?? null,
    materialId: materialEl?.getAttribute("data-fc-id") ?? null,
    materialName: materialEl?.getAttribute("data-fc-name") ?? null,
    sizeName: sizeEl?.getAttribute("data-fc-name") ?? null,
    sizeMini:
      sizeEl?.querySelector<HTMLElement>(".actual-size")?.textContent ?? null,
    sizeOrdinal: sizeEl ? sizes.indexOf(sizeEl) : -1,
    sizeSelected: sizeEl != null,
  };
}

function triggerDownload(href: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

const FORMATS: { key: TemplateFormat; label: string }[] = [
  { key: "ai", label: "AI" },
  { key: "psd", label: "PSD" },
  { key: "pdf", label: "PDF" },
];

export default function DownloadTemplate({
  iconSrc,
}: {
  iconSrc: string;
}) {
  const [selections, setSelections] = useState<Selections>({
    model: null,
    materialId: null,
    materialName: null,
    sizeName: null,
    sizeMini: null,
    sizeOrdinal: -1,
    sizeSelected: false,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  // Message shown when the tile is clicked before the required selections are
  // made — names exactly which field(s) are still needed.
  const [requireMsg, setRequireMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Refresh on every document click — selections happen through the existing
  // Configurator click handlers, so we just re-read after they've updated.
  // queueMicrotask defers past their handlers so .selected is current.
  useEffect(() => {
    const refresh = () => queueMicrotask(() => setSelections(readSelections()));
    refresh();
    document.addEventListener("click", refresh);
    return () => document.removeEventListener("click", refresh);
  }, []);

  // Dismiss the picker / require-message when clicking outside the tile.
  useEffect(() => {
    if (!modalOpen && !requireMsg) return;
    const dismiss = () => {
      setModalOpen(false);
      setRequireMsg(null);
    };
    const onDocClick = (e: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) dismiss();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [modalOpen, requireMsg]);

  const spec: TemplateSpec | null = useMemo(() => {
    const model = toTemplateModel(selections.model);
    const material = toTemplateMaterial(selections.materialId);
    const size = toTemplateSize(
      selections.sizeName,
      selections.sizeMini,
      selections.sizeOrdinal,
    );
    return resolveTemplate(model, material, size);
  }, [selections]);

  const eligible = spec !== null;

  // Why the tile can't download yet: list unselected required fields first;
  // if all three are chosen but the combination is unsupported, say so.
  const blockingMessage = useCallback((): string => {
    const missing: string[] = [];
    if (!selections.model) missing.push("model");
    if (!selections.materialId) missing.push("material");
    if (!selections.sizeSelected) missing.push("size");
    if (missing.length > 0) {
      return `Please select a ${joinList(missing)} to download your template.`;
    }
    // Everything is chosen, but it's outside the supported set.
    return "A template isn't available for this model, material and size combination yet.";
  }, [selections]);

  const handleTileClick = useCallback(() => {
    setDownloadError(null);
    if (!eligible) {
      setRequireMsg(blockingMessage());
      setModalOpen(false);
      return;
    }
    setRequireMsg(null);
    setModalOpen((open) => !open);
  }, [eligible, blockingMessage]);

  const closeModal = useCallback(() => setModalOpen(false), []);

  // "Feather · Hemptex® · M" — labels the preview modal from the live selections.
  const modalTitle = useMemo(
    () =>
      [selections.model, selections.materialName, selections.sizeName]
        .filter(Boolean)
        .join(" · "),
    [selections.model, selections.materialName, selections.sizeName],
  );

  // The PDF is the only real asset today (AI/PSD fall back to it), so it backs
  // the inline preview regardless of which format the customer downloads.
  const previewSrc = spec
    ? spec.files.pdf ?? spec.files.ai ?? spec.files.psd ?? null
    : null;

  const handleFormatPick = useCallback(
    async (format: TemplateFormat) => {
      if (!spec) return;
      const href = spec.files[format];
      const filename = spec.downloadFilename[format];
      if (!href || !filename) {
        setDownloadError("That format isn't available yet.");
        return;
      }
      // HEAD-check so a missing asset surfaces as a soft error instead of a
      // confusing zero-byte download. Falls back to triggering the download
      // optimistically if the HEAD itself fails (some static hosts 405 HEAD).
      try {
        const res = await fetch(href, { method: "HEAD" });
        if (!res.ok && res.status !== 405) {
          setDownloadError("Template file not found. Please try again later.");
          return;
        }
      } catch {
        // Network/CORS issue on HEAD — proceed with the download attempt.
      }
      triggerDownload(href, filename);
      setModalOpen(false);
    },
    [spec],
  );

  return (
    <div
      ref={containerRef}
      id="file-1"
      className={`design-option bf-download-template${eligible ? "" : " is-muted"}`}
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-expanded={modalOpen}
      onClick={handleTileClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleTileClick();
        }
      }}
      style={{ cursor: "pointer" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={iconSrc} loading="lazy" alt="" className="image-5" />
      <div className="bf-download-template-body">
        <div className="text-block-15">Download Template</div>
        <div className="text-block-16">AI, PSD, PDF formats</div>
        {requireMsg && !eligible && (
          <div className="bf-template-msg" role="status">
            {requireMsg}
          </div>
        )}
      </div>

      {spec && modalOpen && (
        // Preview-first modal: shows the template + spec, with format choices
        // below. Rendered inside the tile, so stop click bubbling to the tile's
        // own onClick (which would re-toggle the modal).
        <div
          className="bf-template-backdrop"
          onClick={(e) => {
            e.stopPropagation();
            closeModal();
          }}
        >
          <div
            className="bf-template-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Download template — ${modalTitle}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bf-template-modal-head">
              <div>
                <div className="bf-template-modal-title">Download Template</div>
                <div className="bf-template-modal-sub">{modalTitle}</div>
              </div>
              <button
                type="button"
                className="bf-template-close"
                aria-label="Close"
                onClick={closeModal}
              >
                ✕
              </button>
            </div>

            <div className="bf-template-preview">
              {previewSrc ? (
                <iframe
                  src={`${previewSrc}#toolbar=0&navpanes=0&view=FitH`}
                  title={`Template preview — ${modalTitle}`}
                  className="bf-template-frame"
                />
              ) : (
                <div className="bf-template-noframe">
                  Preview unavailable for this template.
                </div>
              )}
            </div>

            <ul className="bf-template-specs">
              <li>
                <span>Canvas</span>
                <strong>
                  {spec.widthCm} × {spec.heightCm} cm
                </strong>
              </li>
              <li>
                <span>Bleed / safe margin</span>
                <strong>
                  {spec.bleedMm} mm / {spec.safeMarginMm} mm
                </strong>
              </li>
              <li>
                <span>Sleeve</span>
                <strong>
                  {spec.sleeveSide} · {spec.sleeveWidthCm} cm
                </strong>
              </li>
              {spec.cornerRadiusCm != null && (
                <li>
                  <span>Top corner radius</span>
                  <strong>{spec.cornerRadiusCm} cm</strong>
                </li>
              )}
              <li>
                <span>Resolution</span>
                <strong>
                  {spec.dpi} dpi · {spec.colorProfile}
                </strong>
              </li>
            </ul>

            <div className="bf-template-formats-label">
              Choose a format to download
            </div>
            <div
              className="bf-format-picker"
              role="group"
              aria-label="Choose template format"
            >
              {FORMATS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className="bf-format-option"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFormatPick(f.key);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {downloadError && (
              <div className="bf-format-error" role="status">
                {downloadError}
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        /* Fixed, compact tile — its body never grows the card. */
        .bf-download-template { position: relative; }
        .bf-download-template-body { min-width: 0; }
        /* Muted (not disabled) when selections are incomplete: still clickable
           so a tap surfaces the "what's missing" message. */
        .bf-download-template.is-muted .image-5 { opacity: 0.5; }
        .bf-download-template.is-muted .text-block-15 { color: #6b605a; }
        .bf-download-template.is-muted .text-block-16 { color: #a89c93; }

        /* The "what's missing" message overlays below the tile so the card
           stays a fixed size. */
        .bf-template-msg {
          position: absolute;
          left: 0;
          right: 0;
          top: calc(100% + 6px);
          z-index: 20;
          padding: 8px 10px;
          border-radius: 10px;
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 12px;
          line-height: 16px;
          box-shadow: 0 8px 24px rgba(44, 36, 33, 0.12);
          background: #fff;
          border: 1px solid rgba(87, 87, 219, 0.25);
          color: #5757db;
          font-weight: 600;
          cursor: default;
        }

        /* ---- Preview modal ---- */
        .bf-template-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: rgba(28, 22, 20, 0.55);
          cursor: default;
        }
        .bf-template-modal {
          width: 100%;
          max-width: 720px;
          max-height: calc(100vh - 40px);
          display: flex;
          flex-direction: column;
          gap: 16px;
          background: #fff;
          border-radius: 16px;
          padding: 24px;
          box-shadow: 0 24px 60px rgba(28, 22, 20, 0.3);
          font-family: Spacegrotesk, Arial, sans-serif;
          color: #2c2421;
          text-align: left;
          overflow-y: auto;
        }
        .bf-template-modal-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }
        .bf-template-modal-title {
          font-size: 18px;
          font-weight: 700;
          line-height: 24px;
        }
        .bf-template-modal-sub {
          margin-top: 2px;
          font-size: 13px;
          color: #7e6f67;
        }
        .bf-template-close {
          flex: 0 0 auto;
          width: 30px;
          height: 30px;
          border-radius: 8px;
          border: 1px solid #e7e2da;
          background: #fff;
          color: #7e6f67;
          font-size: 14px;
          line-height: 1;
          cursor: pointer;
          transition: background 0.18s ease, color 0.18s ease;
        }
        .bf-template-close:hover { background: #f3efe9; color: #2c2421; }
        .bf-template-close:focus-visible {
          outline: 2px solid #5757db;
          outline-offset: 2px;
        }
        .bf-template-preview {
          border: 1px solid #e7e2da;
          border-radius: 12px;
          overflow: hidden;
          background: #f7f4ef;
        }
        .bf-template-frame {
          display: block;
          width: 100%;
          height: min(60vh, 560px);
          border: 0;
        }
        .bf-template-noframe {
          padding: 40px 16px;
          text-align: center;
          font-size: 13px;
          color: #7e6f67;
        }
        .bf-template-specs {
          list-style: none;
          margin: 0;
          padding: 0;
          display: grid;
          gap: 6px;
        }
        .bf-template-specs li {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
          font-size: 13px;
          line-height: 18px;
        }
        .bf-template-specs span { color: #7e6f67; }
        .bf-template-specs strong { font-weight: 600; text-transform: capitalize; }
        .bf-template-formats-label {
          font-size: 13px;
          font-weight: 600;
          color: #2c2421;
        }
        .bf-format-picker {
          display: flex;
          gap: 8px;
        }
        .bf-format-option {
          flex: 1 1 0;
          padding: 10px;
          background: rgba(87, 87, 219, 0.06);
          color: #5757db;
          border: 1px solid rgba(87, 87, 219, 0.25);
          border-radius: 8px;
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 14px;
          font-weight: 700;
          letter-spacing: 0.02em;
          cursor: pointer;
          transition: background 0.18s ease, border-color 0.18s ease,
            color 0.18s ease;
        }
        .bf-format-option:hover {
          background: #5757db;
          border-color: #5757db;
          color: #fff;
        }
        .bf-format-option:focus-visible {
          outline: 2px solid #5757db;
          outline-offset: 2px;
        }
        .bf-format-error {
          font-size: 12px;
          line-height: 16px;
          color: #c0392b;
        }
      `}</style>
    </div>
  );
}
