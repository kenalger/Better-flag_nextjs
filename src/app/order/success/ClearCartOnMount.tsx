"use client";

import { useEffect } from "react";
import { useCart } from "@/lib/cart";

/**
 * Empties the local cart on the order-success page so the user lands on
 * the next page with a fresh cart.
 */
export default function ClearCartOnMount() {
  const { clear } = useCart();
  useEffect(() => {
    clear();
    // We only want this to run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
