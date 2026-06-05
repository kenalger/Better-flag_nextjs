"use client";

import { useState } from "react";
import Link from "next/link";
import { type CartOption, type CustomCartItem, type RtbCartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/shop";

/**
 * Shared line-item rows used by the cart drawer (Cart.tsx) and the
 * dedicated checkout page (app/checkout/page.tsx). Keeping them here
 * avoids duplication and guarantees both surfaces render identically.
 *
 * The two surfaces differ only in chrome (drawer vs. full-bleed page);
 * the row layout itself is the same.
 */

export function Badge({ kind }: { kind: "rtb" | "custom" }) {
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
        background: isCustom ? "rgba(87, 87, 219, 0.12)" : "rgba(255, 95, 42, 0.12)",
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

export function TrashButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Remove item"
      title="Remove"
      style={{
        background: "transparent",
        border: "none",
        color: "#c0392b",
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
}: {
  item: RtbCartItem;
  onRemove: () => void;
  onQuantityChange: (q: number) => void;
  onLinkClick?: () => void;
  thumbSize?: number;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `${thumbSize ?? 72}px 1fr auto`,
        gap: 12,
        padding: "14px 0",
        borderBottom: "1px solid #f0ebe3",
      }}
    >
      <Thumb src={item.imageUrl} alt={item.productName} size={thumbSize} />
      <div>
        <div style={{ lineHeight: 1.3 }}>
          <Badge kind="rtb" />
          <Link
            href={`/product/${item.productSlug}`}
            onClick={onLinkClick}
            style={{
              color: "#2c2421",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            {item.productName}
          </Link>
        </div>
        <div style={{ color: "#7e6f67", fontSize: 12, marginTop: 4 }}>
          {item.skuLabel}
        </div>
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
            color: "#2c2421",
            whiteSpace: "nowrap",
          }}
        >
          {formatPrice(item.unitPrice * item.quantity, item.currency)}
        </div>
        <TrashButton onClick={onRemove} />
      </div>
    </div>
  );
}

/**
 * Compact accessories summary for a custom-flag cart line. Collapsed by
 * default to keep the row small; the "View" toggle reveals each accessory
 * with a small thumbnail, name, and quantity.
 */
function AccessoriesList({ accessories }: { accessories: CartOption[] }) {
  const [open, setOpen] = useState(false);
  const count = accessories.reduce((sum, a) => sum + (a.quantity ?? 1), 0);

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
        <span style={{ color: "#a89c93" }}>
          Accessories ({accessories.length}):
        </span>
        <span style={{ color: "#5757DB", fontWeight: 600 }}>
          {open ? "Hide" : "View"}
        </span>
        <span
          aria-hidden
          style={{
            color: "#5757DB",
            fontSize: 9,
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform 0.15s ease",
          }}
        >
          ▼
        </span>
      </button>
      {!open && (
        <span style={{ color: "#a89c93", marginLeft: 4 }}>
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
                  border: "1px solid #f0ebe3",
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
              <span style={{ color: "#2c2421" }}>{a.name}</span>
              <span style={{ color: "#a89c93", marginLeft: "auto" }}>
                ×{a.quantity ?? 1}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomRow({
  item,
  onRemove,
  onLinkClick,
  thumbSize,
}: {
  item: CustomCartItem;
  onRemove: () => void;
  onLinkClick?: () => void;
  thumbSize?: number;
}) {
  const { selections, totals } = item;
  const summary: { label: string; value: string }[] = [];
  if (selections.model?.name) summary.push({ label: "Model", value: selections.model.name });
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
        borderBottom: "1px solid #f0ebe3",
      }}
    >
      <Thumb src={item.imageUrl} alt={item.flagName} size={thumbSize} />
      <div>
        <div style={{ lineHeight: 1.3 }}>
          <Badge kind="custom" />
          <Link
            href={`/custom-flags/${item.flagSlug}`}
            onClick={onLinkClick}
            style={{
              color: "#2c2421",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            {item.flagName}
          </Link>
        </div>
        <div
          style={{
            color: "#7e6f67",
            fontSize: 11,
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {summary.map((row) => (
            <div key={row.label}>
              <span style={{ color: "#a89c93" }}>{row.label}:</span>{" "}
              <span style={{ color: "#2c2421" }}>{row.value}</span>
            </div>
          ))}
          {selections.accessories.length > 0 && (
            <AccessoriesList accessories={selections.accessories} />
          )}
          {item.design && (
            <div style={{ marginTop: 4 }}>
              <a
                href={item.design.url}
                target="_blank"
                rel="noreferrer"
                style={{ color: "#5757DB", textDecoration: "none" }}
              >
                📎 {item.design.name}
              </a>
            </div>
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
            color: "#2c2421",
            whiteSpace: "nowrap",
          }}
        >
          {formatPrice(totals.total, item.currency)}
        </div>
        <TrashButton onClick={onRemove} />
      </div>
    </div>
  );
}
