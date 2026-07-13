"use client";

import { useState } from "react";
import Link from "next/link";
import { type CartOption, type CustomCartItem, type RtbCartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/shop";
import { formatWeight } from "@/lib/format-weight";

/**
 * Shared line-item rows used by the cart drawer (Cart.tsx) and the
 * dedicated checkout page (app/checkout/page.tsx). Keeping them here
 * avoids duplication and guarantees both surfaces render identically.
 *
 * The two surfaces differ only in chrome (drawer vs. full-bleed page);
 * the row layout itself is the same.
 */

/**
 * Color palette for a line-item row. The default targets the light cart
 * surfaces; `onDark` targets the purple Order Summary panel on /checkout.
 */
function rowTheme(onDark?: boolean) {
  return onDark
    ? {
        border: "1px solid rgba(255, 255, 255, 0.25)",
        name: "#fff",
        label: "rgba(255, 255, 255, 0.7)",
        value: "#fff",
        muted: "#e7e3e3",
        price: "#fff",
        link: "#fff",
        trash: "#ffb3b3",
      }
    : {
        border: "1px solid #f0ebe3",
        name: "#2c2421",
        label: "#a89c93",
        value: "#2c2421",
        muted: "#7e6f67",
        price: "#2c2421",
        link: "#5757DB",
        trash: "#c0392b",
      };
}

/**
 * Small SKU reference chip rendered under the product name. Monospace,
 * subdued, intentionally low-contrast so it reads as a reference, not a
 * feature. Hidden when sku is null/empty.
 */
function SkuChip({ sku, onDark }: { sku: string | null | undefined; onDark?: boolean }) {
  if (!sku) return null;
  return (
    <span
      style={{
        display: "inline-block",
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
        fontSize: 11,
        letterSpacing: 0.2,
        color: onDark ? "rgba(255, 255, 255, 0.7)" : "#7e6f67",
        marginTop: 3,
      }}
      aria-label={`SKU ${sku}`}
    >
      {sku}
    </span>
  );
}

export function Badge({ kind, onDark }: { kind: "rtb" | "custom"; onDark?: boolean }) {
  const isCustom = kind === "custom";
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 6px",
        borderRadius: 4,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: 0.4,
        textTransform: "uppercase",
        background: onDark
          ? "#fff"
          : isCustom
            ? "rgba(87, 87, 219, 0.12)"
            : "rgba(255, 95, 42, 0.12)",
        color: isCustom ? "#5757DB" : "#FF5F2A",
        marginRight: 6,
        verticalAlign: "middle",
      }}
    >
      {isCustom ? "Custom" : "RTB"}
    </span>
  );
}

export function Thumb({
  src,
  alt,
  size = 72,
}: {
  src: string | null;
  alt: string;
  size?: number;
}) {
  return (
    <div
      style={{
        width: size,
        height: size,
        background: "#f5f5f5",
        borderRadius: 8,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      )}
    </div>
  );
}

export function TrashButton({
  onClick,
  color = "#c0392b",
}: {
  onClick: () => void;
  color?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Remove item"
      title="Remove"
      style={{
        background: "transparent",
        border: "none",
        color,
        cursor: "pointer",
        padding: 4,
        margin: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        lineHeight: 0,
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      </svg>
    </button>
  );
}

export function RtbRow({
  item,
  onRemove,
  onQuantityChange,
  onLinkClick,
  thumbSize,
  onDark,
}: {
  item: RtbCartItem;
  onRemove: () => void;
  onQuantityChange: (q: number) => void;
  onLinkClick?: () => void;
  thumbSize?: number;
  onDark?: boolean;
}) {
  const theme = rowTheme(onDark);
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `${thumbSize ?? 72}px 1fr auto`,
        gap: 12,
        padding: "14px 0",
        borderBottom: theme.border,
      }}
    >
      <Thumb src={item.imageUrl} alt={item.productName} size={thumbSize} />
      <div>
        <div style={{ lineHeight: 1.3 }}>
          <Badge kind="rtb" onDark={onDark} />
          <Link
            href={`/product/${item.productSlug}`}
            onClick={onLinkClick}
            style={{
              color: theme.name,
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            {item.productName}
          </Link>
        </div>
        <div style={{ color: theme.muted, fontSize: 12, marginTop: 4 }}>
          {item.skuLabel}
        </div>
        {item.catalogSku && (
          <div>
            <SkuChip sku={item.catalogSku} onDark={onDark} />
          </div>
        )}
        {formatWeight(item.weightGrams) && (
          <div
            style={{
              color: theme.label,
              fontSize: 11,
              marginTop: 2,
            }}
          >
            ≈ {formatWeight(item.weightGrams)} per piece
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
          <input
            type="number"
            min={1}
            value={item.quantity}
            onChange={(e) =>
              onQuantityChange(parseInt(e.target.value, 10) || 1)
            }
            style={{
              width: 56,
              padding: "4px 8px",
              border: "1px solid #cbcbcb",
              borderRadius: 6,
              fontSize: 13,
            }}
          />
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            fontSize: 14,
            color: theme.price,
            whiteSpace: "nowrap",
          }}
        >
          {formatPrice(item.unitPrice * item.quantity, item.currency)}
        </div>
        <TrashButton onClick={onRemove} color={theme.trash} />
      </div>
    </div>
  );
}

/**
 * Compact accessories summary for a custom-flag cart line. Collapsed by
 * default to keep the row small; the "View" toggle reveals each accessory
 * with a small thumbnail, name, and quantity.
 */
function AccessoriesList({
  accessories,
  onDark,
}: {
  accessories: CartOption[];
  onDark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const count = accessories.reduce((sum, a) => sum + (a.quantity ?? 1), 0);
  const theme = rowTheme(onDark);
  const toggleColor = onDark ? "#fff" : "#5757DB";

  return (
    <div style={{ marginTop: 2 }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          background: "none",
          border: "none",
          padding: 0,
          cursor: "pointer",
          font: "inherit",
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
        }}
      >
        <span style={{ color: theme.label }}>
          Accessories ({accessories.length}):
        </span>
        <span style={{ color: toggleColor, fontWeight: 600 }}>
          {open ? "Hide" : "View"}
        </span>
        <span
          aria-hidden
          style={{
            color: toggleColor,
            fontSize: 9,
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform 0.15s ease",
          }}
        >
          ▼
        </span>
      </button>
      {!open && (
        <span style={{ color: theme.label, marginLeft: 4 }}>
          {count} item{count === 1 ? "" : "s"}
        </span>
      )}
      {open && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            marginTop: 6,
            paddingLeft: 2,
          }}
        >
          {accessories.map((a) => (
            <div
              key={a.id}
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  background: "#fff",
                  border: theme.border,
                  borderRadius: 6,
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                {a.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.image}
                    alt={a.name}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                    }}
                  />
                )}
              </div>
              <span style={{ color: theme.value }}>{a.name}</span>
              <span style={{ color: theme.label, marginLeft: "auto" }}>
                ×{a.quantity ?? 1}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** File extension (uppercase, no dot) from a filename, or "FILE". */
function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toUpperCase() : "FILE";
}

const IMAGE_EXTENSIONS = new Set(["PNG", "JPG", "JPEG"]);

/**
 * Design-file attachment shown on a custom-flag cart line. The design is
 * uploaded to public Storage at Add-to-Cart, so `design.url` is a real,
 * fetchable URL. For raster formats (PNG/JPG/JPEG) we render an actual
 * thumbnail preview; other formats (PDF/AI/EPS) fall back to an extension
 * badge. Either way the file name stays visible and links to the file.
 */
function DesignAttachment({
  design,
  onDark,
}: {
  design: NonNullable<CustomCartItem["design"]>;
  onDark?: boolean;
}) {
  const theme = rowTheme(onDark);
  const ext = fileExtension(design.name);
  const isImage = IMAGE_EXTENSIONS.has(ext);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        marginTop: 6,
      }}
    >
      <a
        href={design.url}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open design file ${design.name}`}
        style={{
          width: 36,
          height: 36,
          background: "#fff",
          border: theme.border,
          borderRadius: 6,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          textDecoration: "none",
        }}
      >
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={design.url}
            alt={design.name}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: 0.3,
              color: theme.muted,
            }}
          >
            {ext}
          </span>
        )}
      </a>
      <a
        href={design.url}
        target="_blank"
        rel="noreferrer"
        style={{
          color: theme.link,
          textDecoration: "none",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
        title={design.name}
      >
        {design.name}
      </a>
    </div>
  );
}

export function CustomRow({
  item,
  onRemove,
  onLinkClick,
  thumbSize,
  onDark,
}: {
  item: CustomCartItem;
  onRemove: () => void;
  onLinkClick?: () => void;
  thumbSize?: number;
  onDark?: boolean;
}) {
  const theme = rowTheme(onDark);
  const { selections, totals } = item;
  const summary: { label: string; value: string }[] = [];
  if (selections.model?.name) summary.push({ label: "Model", value: selections.model.name });
  if (selections.material?.name)
    summary.push({ label: "Material", value: selections.material.name });
  if (selections.size?.name) summary.push({ label: "Size", value: selections.size.name });
  if (selections.configuration?.name)
    summary.push({ label: "Config", value: selections.configuration.name });
  summary.push({ label: "Qty", value: `${item.quantity}×` });
  if (selections.delivery?.name)
    summary.push({ label: "Delivery", value: selections.delivery.name });
  if (selections.designService?.name)
    summary.push({ label: "Design service", value: selections.designService.name });

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `${thumbSize ?? 72}px 1fr auto`,
        gap: 12,
        padding: "14px 0",
        borderBottom: theme.border,
      }}
    >
      <Thumb src={item.imageUrl} alt={item.flagName} size={thumbSize} />
      <div>
        <div style={{ lineHeight: 1.3 }}>
          <Badge kind="custom" onDark={onDark} />
          <Link
            href={`/custom-flags/${item.flagSlug}`}
            onClick={onLinkClick}
            style={{
              color: theme.name,
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            {item.flagName}
          </Link>
        </div>
        {item.catalogSku && (
          <div>
            <SkuChip sku={item.catalogSku} onDark={onDark} />
          </div>
        )}
        {formatWeight(item.weightGrams) && (
          <div
            style={{
              color: theme.label,
              fontSize: 11,
              marginTop: 2,
            }}
          >
            ≈ {formatWeight(item.weightGrams)} per piece
          </div>
        )}
        <div
          style={{
            color: theme.muted,
            fontSize: 11,
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {summary.map((row) => (
            <div key={row.label}>
              <span style={{ color: theme.label }}>{row.label}:</span>{" "}
              <span style={{ color: theme.value }}>{row.value}</span>
            </div>
          ))}
          {selections.accessories.length > 0 && (
            <AccessoriesList
              accessories={selections.accessories}
              onDark={onDark}
            />
          )}
          {item.design && (
            <DesignAttachment design={item.design} onDark={onDark} />
          )}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            fontSize: 14,
            color: theme.price,
            whiteSpace: "nowrap",
          }}
        >
          {formatPrice(totals.total, item.currency)}
        </div>
        <TrashButton onClick={onRemove} color={theme.trash} />
      </div>
    </div>
  );
}
