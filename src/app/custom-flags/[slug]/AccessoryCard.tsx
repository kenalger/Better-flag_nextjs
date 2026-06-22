"use client";

import { useEffect, useRef, useState } from "react";
import type { CustomFlagAccessory } from "@/lib/shop";

/** Window event QuoteWidget listens to so its totals/cart stay in sync with
 *  each accessory's quantity. */
export const ACCESSORY_EVENT = "bf-accessory-change";

/** Window event QuoteWidget broadcasts when the flag quantity tier changes
 *  (tier card click OR custom-quantity submit). Accessory cards listen and
 *  auto-match their qty so "10 flags" → 10 of each selected accessory. */
export const FLAG_QTY_EVENT = "bf-flag-qty-change";

export type AccessoryChange = {
  id: string;
  name: string;
  price: number;
  image?: string;
  quantity: number;
};

export type FlagQtyChange = {
  quantity: number;
};

const parsePrice = (raw: string | null): number => {
  if (!raw) return 0;
  const m = raw.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
};

/**
 * Single accessory tile with its own quantity state. Clicking the card
 * toggles selection (0 ↔ flag qty); the +/- stepper adjusts the quantity
 * directly. Each change is broadcast on `window` so the floating QuoteWidget
 * can price accessories flat (price × quantity).
 *
 * Auto-sync: when the customer changes the flag quantity (tier card or
 * custom quantity), any currently-selected accessory updates its qty to
 * match so the line items stay in lock-step (10 flags → 10 of each accessory).
 */
export default function AccessoryCard({
  accessory,
}: {
  accessory: CustomFlagAccessory;
}) {
  const [qty, setQty] = useState(0);
  const [flagQty, setFlagQty] = useState(1);

  const priceLabel = accessory.discountedPrice ?? accessory.price ?? "—";
  const price = parsePrice(accessory.discountedPrice ?? accessory.price);

  const broadcast = (quantity: number) => {
    if (typeof window === "undefined") return;
    const detail: AccessoryChange = {
      id: accessory.id,
      name: accessory.name,
      price,
      image: accessory.imageUrl ?? undefined,
      quantity,
    };
    window.dispatchEvent(new CustomEvent(ACCESSORY_EVENT, { detail }));
  };

  const update = (next: number) => {
    const clamped = Math.max(0, next);
    setQty(clamped);
    broadcast(clamped);
  };

  // Listen for flag-qty changes. Refs keep the listener stable across
  // re-renders while still reading the latest qty.
  const qtyRef = useRef(qty);
  qtyRef.current = qty;
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<FlagQtyChange>).detail;
      const next = Math.max(1, detail?.quantity ?? 0);
      setFlagQty(next);
      // Only auto-sync accessories the customer has actually selected —
      // an unselected accessory (qty 0) stays unselected.
      if (qtyRef.current > 0) {
        setQty(next);
        broadcast(next);
      }
    };
    window.addEventListener(FLAG_QTY_EVENT, handler);
    return () => window.removeEventListener(FLAG_QTY_EVENT, handler);
    // broadcast() closes over accessory props, but those never change for
    // a given card so we don't need to re-bind on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessory.id, accessory.name, accessory.imageUrl, price]);

  // Clicking the card to select sets qty to the current flag qty so the
  // customer doesn't have to step from 1 → N for every accessory.
  const toggleSelection = () => update(qty > 0 ? 0 : flagQty);

  return (
    <div
      className={`accessories-option${qty > 0 ? " selected" : ""}`}
      role="button"
      tabIndex={0}
      onClick={toggleSelection}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleSelection();
        }
      }}
    >
      {accessory.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={accessory.imageUrl}
          loading="lazy"
          alt={accessory.name}
          className="accessories-image"
        />
      )}
      <div className="text-block-13">{accessory.name}</div>
      {accessory.skuCode && (
        <span
          className="accessory-sku"
          style={{
            display: "inline-block",
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
            fontSize: 11,
            letterSpacing: 0.2,
            color: "#7e6f67",
            marginTop: 2,
          }}
          aria-label={`SKU ${accessory.skuCode}`}
        >
          {accessory.skuCode}
        </span>
      )}
      <div className="price-container">
        <div className="accessories-price">{priceLabel}</div>
        <div
          className="accessory-stepper"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="accessory-step"
            aria-label={`Remove one ${accessory.name}`}
            onClick={() => update(qty - 1)}
          >
            −
          </button>
          <span className="accessory-qty">{qty}</span>
          <button
            type="button"
            className="accessory-step accessory-step-add"
            aria-label={`Add one ${accessory.name}`}
            onClick={() => update(qty + 1)}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
