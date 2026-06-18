"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CART_OPEN_EVENT, CART_STATE_EVENT, useCart } from "@/lib/cart";
import type { CartStateChange } from "@/lib/cart";
import { formatPrice } from "@/lib/shop";
import { CustomRow, RtbRow } from "@/components/CartLineItems";

export default function Cart() {
  const router = useRouter();
  const { items, removeItem, updateQuantity } = useCart();
  const [open, setOpen] = useState(false);

  // Other components can fire `bf-cart-open` to open the drawer
  // (e.g. ProductBuyForm after Add to Cart).
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener(CART_OPEN_EVENT, handler);
    return () => window.removeEventListener(CART_OPEN_EVENT, handler);
  }, []);

  // Broadcast open/close so other fixed UI (the configurator quote bar) can
  // move out of the drawer's way. Fires on every change, including close.
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent<CartStateChange>(CART_STATE_EVENT, { detail: { open } }),
    );
  }, [open]);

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

  const goToCheckout = () => {
    if (items.length === 0) return;
    setOpen(false);
    router.push("/checkout");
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
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  margin: "22px 0 8px",
                }}
              >
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    color: "#5757DB",
                    fontWeight: 600,
                    fontSize: 14,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    whiteSpace: "nowrap",
                  }}
                >
                  <span aria-hidden>←</span> Continue Shopping
                </button>
              </div>
              <p style={{ color: "#7e6f67", marginTop: 32, textAlign: "center" }}>
                Your cart is empty.
              </p>
            </>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  margin: "22px 0 8px",
                }}
              >
                <h4
                  style={{
                    margin: 0,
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
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    color: "#5757DB",
                    fontWeight: 600,
                    fontSize: 14,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    whiteSpace: "nowrap",
                  }}
                >
                  <span aria-hidden>←</span> Continue Shopping
                </button>
              </div>
              {items.map((item) =>
                item.kind === "rtb" ? (
                  <RtbRow
                    key={item.id}
                    item={item}
                    onRemove={() => removeItem(item.id)}
                    onQuantityChange={(q) => updateQuantity(item.id, q)}
                    onLinkClick={() => setOpen(false)}
                  />
                ) : (
                  <CustomRow
                    key={item.id}
                    item={item}
                    onRemove={() => removeItem(item.id)}
                    onLinkClick={() => setOpen(false)}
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
            onClick={goToCheckout}
            disabled={items.length === 0}
            style={{
              width: "100%",
              textAlign: "center",
              background: items.length === 0 ? "#cbcbcb" : "#FF5F2A",
              color: "#fff",
              padding: "12px 16px",
              borderRadius: 10,
              border: "none",
              fontWeight: 700,
              cursor: items.length === 0 ? "not-allowed" : "pointer",
              fontFamily: "inherit",
              fontSize: 14,
            }}
          >
            Continue to Checkout
          </button>
          <p style={{ fontSize: 11, color: "#7e6f67", textAlign: "center", marginTop: 8 }}>
            Cards, Apple Pay, Google Pay, iDEAL &amp; more via Stripe.
          </p>
        </footer>
      </aside>
    </>
  );
}
