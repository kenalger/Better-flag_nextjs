import Stripe from "stripe";

let _stripe: Stripe | null = null;

/**
 * Lazy server-side Stripe client. Throws a clear error at first use if the
 * key is missing, instead of crashing module-load time.
 */
export function getStripe(): Stripe {
  if (_stripe) return _stripe;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error(
      "STRIPE_SECRET_KEY is not set. Add it to .env.local from your Stripe dashboard.",
    );
  }
  _stripe = new Stripe(key, {
    // Pin to a specific API version so behavior is reproducible across
    // deploys; bump deliberately when you upgrade the dashboard.
    apiVersion: "2026-04-22.dahlia",
  });
  return _stripe;
}
