/**
 * Fulfillment routing — maps a paid custom-flag line onto ONE of the three
 * in-scope production routes and carries everything the post-payment webhook
 * needs to deliver output to the right partner by email.
 *
 * This wraps the existing `resolveModule()` route resolver (pricing-modules.ts)
 * so there is a single source of truth for "which partner makes this flag":
 *
 *   Module (resolveModule)  →  Route  →  Recipient / output
 *   ----------------------     -----     ---------------------------------------
 *   hemptexNl (Module 3)    →  R1    →   PDF Job Order → Hemptex NL partner
 *   interflagNl (Module 2)  →  R4    →   XML file (+ Job Order PDF) → Intervlag
 *   china (Module 1)        →  R5    →   PDF Job Order → CiCLO China partner
 *
 * Only R1/R4/R5 are wired here. R2 (Hemptex India) and R3 (Fahnen Gaertner)
 * are explicitly out of scope — the configurator can't select them today, so
 * they never reach this code.
 *
 * See skills/pdfroute.md §1 (output-format-per-route) and handoff.md §10 #14.
 */

import { resolveModule, type ModuleKey } from "./pricing-modules";

export type Route = "R1" | "R4" | "R5";

/** Per-route delivery config. */
export type RouteConfig = {
  route: Route;
  /**
   * Human label for the Job Order "Production Route" field. These reuse the
   * EXACT strings `productionRouteLabel()` emitted before this refactor so
   * nothing user-visible (email subject, PDF, cover note) changes.
   */
  label: string;
  /**
   * Env var holding the partner's TO address. EACH falls back to
   * `PRODUCTION_EMAIL` when unset (see `routeRecipient`), so behaviour is
   * unchanged until the real addresses are filled in.
   */
  recipientEnvKey: "HEMPTEX_NL_EMAIL" | "INTERVLAG_ORDER_EMAIL" | "CICLO_CN_EMAIL";
  /** Primary output artifact for this route. */
  outputType: "pdf" | "xml";
  /** Whether the Intervlag XML file(s) are attached to the production email. */
  attachXml: boolean;
  /** Route-specific production notes appended to the Job Order notes. */
  notes: string[];
};

export const ROUTE_CONFIG: Record<Route, RouteConfig> = {
  R1: {
    route: "R1",
    label: "MODULE 3: HEMPTEX® NETHERLANDS",
    recipientEnvKey: "HEMPTEX_NL_EMAIL",
    outputType: "pdf",
    attachXml: false,
    notes: [
      "Material Constraints: Use ONLY 140GSM Hemptex natural hemp fabric. No substitutions.",
    ],
  },
  R4: {
    route: "R4",
    label: "MODULE 2: INTERFLAG (CiCLO® MADE IN NL)",
    recipientEnvKey: "INTERVLAG_ORDER_EMAIL",
    outputType: "xml",
    attachXml: true,
    notes: [],
  },
  R5: {
    route: "R5",
    label: "MODULE 1: MADE IN CHINA (CiCLO®)",
    recipientEnvKey: "CICLO_CN_EMAIL",
    outputType: "pdf",
    attachXml: false,
    notes: [
      "Print: SINGLE-SIDED MIRROR PRINT. Image reads through to the reverse (mirror); do not print both sides.",
    ],
  },
};

/** Map an existing production module onto its fulfillment route. */
function routeForModule(moduleKey: ModuleKey): Route {
  switch (moduleKey) {
    case "hemptexNl":
      return "R1";
    case "interflagNl":
      return "R4";
    case "china":
      return "R5";
    default: {
      // Exhaustiveness guard — a new ModuleKey must be handled here.
      const _exhaustive: never = moduleKey;
      return _exhaustive;
    }
  }
}

/**
 * Resolve the fulfillment route for a custom-flag line from its material +
 * delivery selections. Reuses `resolveModule()` so pricing and fulfillment can
 * never disagree on which partner makes a flag.
 *
 * Falls back to R5 (China / default) when the selections don't resolve to a
 * module — matching `productionRouteLabel()`'s original fallback semantics:
 * we'd rather email production a default-route dispatch than skip it entirely.
 */
export function resolveRoute(args: {
  material: string | null;
  deliveryId: string | null;
}): RouteConfig {
  const moduleKey = resolveModule(args.material, args.deliveryId);
  const route = moduleKey ? routeForModule(moduleKey) : "R5";
  return ROUTE_CONFIG[route];
}

/**
 * Resolve the production email recipient for a route. Each route has its own
 * env key (HEMPTEX_NL_EMAIL / INTERVLAG_ORDER_EMAIL / CICLO_CN_EMAIL); if that
 * is unset it falls back to the optional catch-all `PRODUCTION_EMAIL`.
 *
 * There is NO hardcoded default address — the old `okapokafernado@gmail.com`
 * catch-all was removed so a paid order can never silently email a stale
 * personal inbox. Returns `null` when nothing is configured; the caller must
 * skip the send (and log) rather than guessing a recipient.
 */
export function routeRecipient(config: RouteConfig): string | null {
  const recipient =
    process.env[config.recipientEnvKey] || process.env.PRODUCTION_EMAIL;
  return recipient && recipient.trim() ? recipient.trim() : null;
}
