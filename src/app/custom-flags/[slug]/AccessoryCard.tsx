"use client";

import { useState } from "react";
import type { CustomFlagAccessory } from "@/lib/shop";

/** Window event QuoteWidget listens to so its totals/cart stay in sync with
 *  each accessory's quantity. */
export const ACCESSORY_EVENT = "bf-accessory-change";

export type AccessoryChange = {
  id: string;
  name: string;
  price: number;
  image?: string;
  quantity: number;
};

const parsePrice = (raw: string | null): number => {
  if (!raw) return 0;
  const m = raw.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
};

/**
 * Single accessory tile with its own quantity state. Clicking the card
 * toggles selection (0 ↔ 1); the +/- stepper adjusts the quantity directly.
 * Each change is broadcast on `window` so the floating QuoteWidget can price
 * accessories flat (price × quantity, independent of the flag count).
 */
export default function AccessoryCard({
  accessory,
}: {
  accessory: CustomFlagAccessory;
}) {
  const [qty, setQty] = useState(0);

  const priceLabel = accessory.discountedPrice ?? accessory.price ?? "—";
  const price = parsePrice(accessory.discountedPrice ?? accessory.price);

  const update = (next: number) => {
    const clamped = Math.max(0, next);
    setQty(clamped);
    if (typeof window !== "undefined") {
      const detail: AccessoryChange = {
        id: accessory.id,
        name: accessory.name,
        price,
        image: accessory.imageUrl ?? undefined,
        quantity: clamped,
      };
      window.dispatchEvent(new CustomEvent(ACCESSORY_EVENT, { detail }));
    }
  };

  return (
    <div
      className={`accessories-option${qty > 0 ? " selected" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => update(qty > 0 ? 0 : 1)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          update(qty > 0 ? 0 : 1);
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
