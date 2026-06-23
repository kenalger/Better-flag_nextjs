import type { CartItem } from "./cart";

/**
 * Total shipping weight of a cart, in integer grams.
 *
 * Lives in its OWN module (no "use client") so it can be called from BOTH the
 * client (`/checkout`) and the server (`/api/checkout/request-quote`). It used
 * to live in `cart.ts`, but that module is `"use client"` and calling a client
 * function from a server route throws ("cartTotalGrams is on the client").
 * `cart.ts` re-exports this so existing client imports keep working.
 *
 * Missing / null line weights contribute 0 — per locked Decision #4 in
 * skills/weightAndShipping.md ("treat missing as 0 g").
 */
export function cartTotalGrams(items: CartItem[]): number {
  let total = 0;
  for (const item of items) {
    const perUnit = item.weightGrams ?? 0;
    total += perUnit * item.quantity;
  }
  return total;
}
