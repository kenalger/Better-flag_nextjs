"use client";

import { useEffect, useState } from "react";

/**
 * Tiny localStorage-backed cart. Persists across navigation, syncs across
 * tabs via the native `storage` event + a custom `bf-cart-changed` event
 * that we dispatch in the same tab (since `storage` doesn't fire there).
 *
 * Two kinds of lines live side by side:
 *  - `rtb`    Ready-to-buy: one SKU, one fixed price. Looked up server-side
 *             at checkout, so the line only stores identifiers + a snapshot
 *             of the displayed price.
 *  - `custom` Custom flag: a frozen snapshot of the configurator state —
 *             selections, computed totals, preview image, and (optionally)
 *             an already-uploaded design file URL. Each add creates its own
 *             line because configurations are almost always unique.
 */

export type CartOption = {
  type: string;
  id: string;
  name: string;
  price?: number;
  quantity?: number;
  image?: string;
};

export type RtbCartItem = {
  kind: "rtb";
  /** Unique line id within the cart (one line per SKU). */
  id: string;
  productSlug: string;
  productName: string;
  skuId: string;
  skuLabel: string;
  imageUrl: string | null;
  unitPrice: number;
  currency: string;
  quantity: number;
  /** Catalog SKU code from skus.sku_code. Optional so legacy cart lines
   *  (loaded before this field existed) still load. See skills/skuSetup.md. */
  catalogSku?: string | null;
  /** Per-piece shipping weight in integer grams. Optional same reason as
   *  catalogSku. See skills/unit_measurement.md. */
  weightGrams?: number | null;
};

export type CustomCartItem = {
  kind: "custom";
  /** Unique line id — every add creates a new line. */
  id: string;
  flagSlug: string;
  flagName: string;
  imageUrl: string | null;
  currency: string;
  /** Total number of flags (mirrors `selections.pricing.quantity`). */
  quantity: number;
  selections: {
    model: CartOption | null;
    material?: CartOption | null;
    size: CartOption | null;
    pricing: CartOption | null;
    configuration: CartOption | null;
    accessories: CartOption[];
    delivery: CartOption;
    designService: CartOption | null;
  };
  totals: {
    perFlag: number;
    /** Flat accessories cost (Σ price × per-accessory qty), added once. */
    accessoriesTotal: number;
    configPrice: number;
    deliveryPrice: number;
    designPrice: number;
    /** Pre-shipping cost (flags + accessories + configuration + design). */
    subtotal: number;
    /** Subtotal + shipping/delivery surcharge. */
    total: number;
  };
  /**
   * Unit price used to build the Stripe line item. We send `quantity` to
   * Stripe, so per-unit must absorb flat fees: this is `total / quantity`
   * rounded to 2dp so the Stripe total matches what the user sees in the
   * cart, even when the configuration includes a flat config / design fee.
   */
  unitPrice: number;
  design: {
    url: string;
    name: string;
  } | null;
  /** Catalog SKU computed at Add-to-Cart by buildCatalogSku(). Optional so
   *  legacy cart lines still load. See skills/skuSetup.md. */
  catalogSku?: string | null;
  /** Per-flag shipping weight in integer grams (NOT multiplied by quantity).
   *  Optional same reason as catalogSku. See skills/unit_measurement.md. */
  weightGrams?: number | null;
};

export type CartItem = RtbCartItem | CustomCartItem;

const STORAGE_KEY = "bf-cart-v1";
const CHANGE_EVENT = "bf-cart-changed";

function migrate(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as Partial<CartItem> & { kind?: string };
      // Pre-v2 entries were all ready-to-buy and had no `kind` discriminator.
      if (!item.kind) return { ...(item as RtbCartItem), kind: "rtb" as const };
      if (item.kind === "rtb" || item.kind === "custom") return item as CartItem;
      return null;
    })
    .filter((x): x is CartItem => x !== null);
}

function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return migrate(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function isRtb(item: CartItem): item is RtbCartItem {
  return item.kind === "rtb";
}
export function isCustom(item: CartItem): item is CustomCartItem {
  return item.kind === "custom";
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    const sync = () => setItems(readCart());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return {
    items,
    rtbItems: items.filter(isRtb),
    customItems: items.filter(isCustom),
    addRtbItem(payload: Omit<RtbCartItem, "id" | "kind">) {
      const cur = readCart();
      const existing = cur.find(
        (x): x is RtbCartItem => isRtb(x) && x.skuId === payload.skuId,
      );
      const next: CartItem[] = existing
        ? cur.map((x) =>
            isRtb(x) && x.skuId === payload.skuId
              ? { ...x, quantity: x.quantity + payload.quantity }
              : x,
          )
        : [
            ...cur,
            {
              ...payload,
              kind: "rtb" as const,
              id: `${payload.skuId}-${Date.now().toString(36)}`,
            },
          ];
      writeCart(next);
    },
    addCustomItem(payload: Omit<CustomCartItem, "id" | "kind">) {
      // Custom items always create a new line — configurations are
      // unique by design and merging them would obscure the differences.
      const next: CartItem[] = [
        ...readCart(),
        {
          ...payload,
          kind: "custom" as const,
          id: `custom-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
        },
      ];
      writeCart(next);
    },
    updateQuantity(id: string, quantity: number) {
      writeCart(
        readCart().map((x) =>
          x.id === id ? { ...x, quantity: Math.max(1, quantity) } : x,
        ),
      );
    },
    removeItem(id: string) {
      writeCart(readCart().filter((x) => x.id !== id));
    },
    clear() {
      writeCart([]);
    },
  };
}

/** Helper that triggers UI elsewhere (e.g. the cart drawer) to open. */
export const CART_OPEN_EVENT = "bf-cart-open";
export function openCart() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CART_OPEN_EVENT));
}

/**
 * Fired by the cart drawer whenever it opens or closes, carrying the new
 * open state in `detail.open`. Lets other fixed-position UI (e.g. the
 * configurator's floating quote bar) get out of the drawer's way so it
 * doesn't cover the checkout button.
 */
export const CART_STATE_EVENT = "bf-cart-state";
export type CartStateChange = { open: boolean };

/**
 * Σ per-piece weight × quantity across all cart lines, in integer grams.
 *
 * Missing / null line weights contribute 0 — per locked Decision #4 in
 * skills/weightAndShipping.md ("treat missing as 0 g"). Server logs a
 * console.warn for visibility when this path is hit at checkout time.
 */
export function cartTotalGrams(items: CartItem[]): number {
  let total = 0;
  for (const item of items) {
    const perUnit = item.weightGrams ?? 0;
    total += perUnit * item.quantity;
  }
  return total;
}
