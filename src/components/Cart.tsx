"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  CART_OPEN_EVENT,
  useCart,
  type CustomCartItem,
  type RtbCartItem,
} from "@/lib/cart";
import { formatPrice } from "@/lib/shop";

export default function Cart() {
  const { items, removeItem, updateQuantity } = useCart();
  const [open, setOpen] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Other components can fire `bf-cart-open` to open the drawer
  // (e.g. ProductBuyForm after Add to Cart).
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener(CART_OPEN_EVENT, handler);
    return () => window.removeEventListener(CART_OPEN_EVENT, handler);
  }, []);

  // Lock background scroll while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = useMemo(
    () =>
      items.reduce((sum, i) => {
        if (i.kind === "rtb") return sum + i.unitPrice * i.quantity;
        // Custom totals already include flat fees and shipping
        // (delivery is collected at the configurator level, not Stripe).
        return sum + i.totals.total;
      }, 0),
    [items],
  );
  const currency = items[0]?.currency ?? "EUR";

  const startCheckout = async () => {
    if (items.length === 0 || checkingOut) return;
    setCheckingOut(true);
    setCheckoutError(null);
    try {
      const payload = {
        items: items.map((i) =>
          i.kind === "rtb"
            ? {
                kind: "rtb" as const,
                productSlug: i.productSlug,
                productName: i.productName,
                skuId: i.skuId,
                skuLabel: i.skuLabel,
                imageUrl: i.imageUrl,
                quantity: i.quantity,
              }
            : {
                kind: "custom" as const,
                flagSlug: i.flagSlug,
                flagName: i.flagName,
                imageUrl: i.imageUrl,
                quantity: i.quantity,
                unitPrice: i.unitPrice,
                currency: i.currency,
                selections: i.selections,
                totals: i.totals,
                design: i.design,
              },
        ),
      };
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || `Checkout failed (${res.status}).`);
      }
      window.location.href = data.url;
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Couldn't start checkout.",
      );
      setCheckingOut(false);
    }
  };

  return (
    <>
      {/* Fixed right-center cart button */}
      <button
        type="button"
        aria-label={`Open cart (${itemCount} items)`}
        onClick={() => setOpen(true)}
        style={{
          position: "fixed",
          right: 20,
          top: "50%",
          transform: "translateY(-50%)",
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: "#1a1a1a",
          color: "#fff",
          border: "none",
          boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
          cursor: "pointer",
          zIndex: 60,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="22"
          height="22"
          viewBox="0 0 17 17"
          fill="none"
          aria-hidden
        >
          <path
            d="M2.60592789,2 L0,2 L0,0 L4.39407211,0 L4.84288393,4 L16,4 L16,9.93844589 L3.76940945,12.3694378 L2.60592789,2 Z M15.5,17 C14.6715729,17 14,16.3284271 14,15.5 C14,14.6715729 14.6715729,14 15.5,14 C16.3284271,14 17,14.6715729 17,15.5 C17,16.3284271 16.3284271,17 15.5,17 Z M5.5,17 C4.67157288,17 4,16.3284271 4,15.5 C4,14.6715729 4.67157288,14 5.5,14 C6.32842712,14 7,14.6715729 7,15.5 C7,16.3284271 6.32842712,17 5.5,17 Z"
            fill="currentColor"
            fillRule="nonzero"
          />
        </svg>
        {itemCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              minWidth: 22,
              height: 22,
              borderRadius: 999,
              background: "#FF5F2A",
              color: "#fff",
              fontSize: 12,
              fontWeight: 700,
              padding: "0 6px",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {itemCount}
          </span>
        )}
      </button>

      {/* Backdrop */}
      <div
        onClick={() => setOpen(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.4)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 0.25s ease",
          zIndex: 70,
        }}
      />

      {/* Drawer */}
      <aside
        role="dialog"
        aria-modal
        aria-label="Cart"
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: "min(420px, 100vw)",
          background: "#fff",
          boxShadow: "-12px 0 40px rgba(0,0,0,0.12)",
          transform: open ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
          zIndex: 80,
          display: "flex",
          flexDirection: "column",
          fontFamily: "Spacegrotesk, Arial, sans-serif",
        }}
      >
        <header
          style={{
            padding: "18px 20px",
            borderBottom: "1px solid #e7e2da",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h3 style={{ margin: 0, fontSize: 20 }}>
            Your Cart{" "}
            <span style={{ color: "#7e6f67", fontWeight: 400, fontSize: 14 }}>
              ({itemCount})
            </span>
          </h3>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close cart"
            style={{
              background: "transparent",
              border: "none",
              fontSize: 22,
              cursor: "pointer",
              color: "#7e6f67",
            }}
          >
            ×
          </button>
        </header>

        <div style={{ flex: 1, overflow: "auto", padding: "12px 20px" }}>
          {items.length === 0 ? (
            <p style={{ color: "#7e6f67", marginTop: 32, textAlign: "center" }}>
              Your cart is empty.
            </p>
          ) : (
            <>
              <h4
                style={{
                  margin: "22px 0 8px",
                  fontSize: 19,
                  fontWeight: 700,
                  color: "#2c2421",
                }}
              >
                In your cart{" "}
                <span style={{ color: "#a89c93", fontWeight: 400, fontSize: 15 }}>
                  ({itemCount})
                </span>
              </h4>
              {items.map((item) =>
              item.kind === "rtb" ? (
                <RtbRow
                  key={item.id}
                  item={item}
                  onRemove={() => removeItem(item.id)}
                  onQuantityChange={(q) => updateQuantity(item.id, q)}
                  onClose={() => setOpen(false)}
                />
              ) : (
                <CustomRow
                  key={item.id}
                  item={item}
                  onRemove={() => removeItem(item.id)}
                  onClose={() => setOpen(false)}
                />
              ),
              )}
            </>
          )}
        </div>

        <footer
          style={{
            padding: 20,
            borderTop: "1px solid #e7e2da",
            background: "#fff",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 14,
              marginBottom: 12,
            }}
          >
            <span style={{ color: "#7e6f67" }}>Subtotal</span>
            <strong>{formatPrice(subtotal, currency)}</strong>
          </div>
          <button
            type="button"
            onClick={startCheckout}
            disabled={items.length === 0 || checkingOut}
            style={{
              width: "100%",
              textAlign: "center",
              background:
                items.length === 0 || checkingOut ? "#cbcbcb" : "#FF5F2A",
              color: "#fff",
              padding: "12px 16px",
              borderRadius: 10,
              border: "none",
              fontWeight: 700,
              cursor:
                items.length === 0 || checkingOut ? "not-allowed" : "pointer",
              fontFamily: "inherit",
              fontSize: 14,
            }}
          >
            {checkingOut ? "Redirecting…" : "Continue to Checkout"}
          </button>
          {checkoutError && (
            <p style={{ fontSize: 12, color: "#c0392b", textAlign: "center", marginTop: 8 }}>
              {checkoutError}
            </p>
          )}
          <p style={{ fontSize: 11, color: "#7e6f67", textAlign: "center", marginTop: 8 }}>
            Cards, Apple Pay, Google Pay, iDEAL &amp; more via Stripe.
          </p>
        </footer>
      </aside>
    </>
  );
}

function Badge({ kind }: { kind: "rtb" | "custom" }) {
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

function RtbRow({
  item,
  onRemove,
  onQuantityChange,
  onClose,
}: {
  item: RtbCartItem;
  onRemove: () => void;
  onQuantityChange: (q: number) => void;
  onClose: () => void;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "72px 1fr auto",
        gap: 12,
        padding: "14px 0",
        borderBottom: "1px solid #f0ebe3",
      }}
    >
      <Thumb src={item.imageUrl} alt={item.productName} />
      <div>
        <div style={{ lineHeight: 1.3 }}>
          <Badge kind="rtb" />
          <Link
            href={`/product/${item.productSlug}`}
            onClick={onClose}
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

function CustomRow({
  item,
  onRemove,
  onClose,
}: {
  item: CustomCartItem;
  onRemove: () => void;
  onClose: () => void;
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
        gridTemplateColumns: "72px 1fr auto",
        gap: 12,
        padding: "14px 0",
        borderBottom: "1px solid #f0ebe3",
      }}
    >
      <Thumb src={item.imageUrl} alt={item.flagName} />
      <div>
        <div style={{ lineHeight: 1.3 }}>
          <Badge kind="custom" />
          <Link
            href={`/custom-flags/${item.flagSlug}`}
            onClick={onClose}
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
            <div>
              <span style={{ color: "#a89c93" }}>Accessories:</span>{" "}
              <span style={{ color: "#2c2421" }}>
                {selections.accessories.map((a) => a.name).join(", ")}
              </span>
            </div>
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

function TrashButton({ onClick }: { onClick: () => void }) {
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

function Thumb({ src, alt }: { src: string | null; alt: string }) {
  return (
    <div
      style={{
        width: 72,
        height: 72,
        background: "#f5f5f5",
        borderRadius: 8,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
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
