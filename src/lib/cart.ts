"use client";

import { useEffect, useState } from "react";

/**
 * Tiny localStorage-backed cart. Persists across navigation, syncs across
 * tabs via the native `storage` event + a custom `bf-cart-changed` event
 * that we dispatch in the same tab (since `storage` doesn't fire there).
 */

export type CartItem = {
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
};

const STORAGE_KEY = "bf-cart-v1";
const CHANGE_EVENT = "bf-cart-changed";

function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CHANGE_EVENT));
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
    addItem(payload: Omit<CartItem, "id">) {
      const cur = readCart();
      const existing = cur.find((x) => x.skuId === payload.skuId);
      const next: CartItem[] = existing
        ? cur.map((x) =>
            x.skuId === payload.skuId
              ? { ...x, quantity: x.quantity + payload.quantity }
              : x,
          )
        : [
            ...cur,
            { ...payload, id: `${payload.skuId}-${Date.now().toString(36)}` },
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
