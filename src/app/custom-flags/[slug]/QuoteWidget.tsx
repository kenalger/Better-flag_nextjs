"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  openCart,
  useCart,
  CART_STATE_EVENT,
  type CartOption,
  type CartStateChange,
  type CustomCartItem,
} from "@/lib/cart";
import {
  ACCESSORY_EVENT,
  FLAG_QTY_EVENT,
  type AccessoryChange,
  type FlagQtyChange,
} from "./AccessoryCard";
import { NAV_STATE_EVENT } from "@/components/Navigation";
import {
  BEACH_FLAG_WEIGHTS_GRAMS,
  toShape,
  toSize,
} from "@/lib/pricing-modules";
import { getRectConfig } from "@/lib/rect-flags";
import { buildCatalogSku } from "@/lib/catalog-sku";
import { CONFIG_RESET_EVENT } from "./Configurator";

/**
 * Sticky quote-builder widget + modal that lives on /custom-flags/[slug].
 *
 * Reads the user's configurator selections by watching clicks on the
 * existing option grids (which carry `data-fc-*` attributes set in the
 * server-rendered page). Markup uses the Webflow class names so the bundled
 * CSS in `better-flags.webflow.css` styles it exactly like the live page.
 *
 * "Next Step" opens a confirmation modal. The modal shows the order
 * summary + an optional design upload, and its submit button adds the
 * configured flag to the cart. From the cart, checkout flows through
 * Stripe for both ready-to-buy and custom items.
 */

type OptionType =
  | "model"
  | "material"
  | "size"
  | "pricing"
  | "configuration"
  | "accessory"
  | "delivery"
  | "design";

type OptionData = {
  type: OptionType;
  id: string;
  name: string;
  price: number;
  quantity?: number;
  image?: string;
};

const parsePrice = (raw: string | null): number => {
  if (!raw) return 0;
  const m = raw.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
};

const parseQuantity = (raw: string | null): number => {
  if (!raw) return 0;
  const m = raw.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
};

const formatEuro = (value: number): string =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

/** Reads the current configurator hero image URL (background-image on
 *  `.image-container`) so the cart line can show what the customer saw. */
function readPreviewImage(): string | null {
  if (typeof document === "undefined") return null;
  const el = document.querySelector<HTMLElement>(".image-container");
  if (!el) return null;
  const bg = el.style.backgroundImage || getComputedStyle(el).backgroundImage;
  if (!bg || bg === "none") return null;
  const m = bg.match(/url\((['"]?)(.+?)\1\)/);
  return m ? m[2] : null;
}

const toCartOption = (o: OptionData | null): CartOption | null => {
  if (!o) return null;
  return {
    type: o.type,
    id: o.id,
    name: o.name,
    price: o.price,
    quantity: o.quantity,
    image: o.image,
  };
};

export default function QuoteWidget({
  flagName,
  flagSlug,
}: {
  flagName: string;
  flagSlug: string;
}) {
  const { addCustomItem } = useCart();

  const [model, setModel] = useState<OptionData | null>(null);
  const [material, setMaterial] = useState<OptionData | null>(null);
  const [size, setSize] = useState<OptionData | null>(null);
  const [pricing, setPricing] = useState<OptionData | null>(null);
  const [configuration, setConfiguration] = useState<OptionData | null>(null);
  const [accessories, setAccessories] = useState<OptionData[]>([]);
  // Delivery is "Standard" by default to match the configurator's `.bf-dsel`
  // default class on the standard card.
  const [delivery, setDelivery] = useState<OptionData>({
    type: "delivery",
    id: "standard",
    name: "Standard Production",
    price: 0,
  });
  // Optional design service (€75 flat). Null when not selected.
  const [designService, setDesignService] = useState<OptionData | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  // Hide the floating widget after a successful add-to-cart. It reappears the
  // moment the user changes any configuration selection (effect below), so a
  // shopper building a second flag gets the quote bar back automatically.
  const [dismissed, setDismissed] = useState(false);
  // Slide the floating quote bar out of view while a full-screen overlay is
  // open (the cart drawer or the nav menu) so it doesn't sit on top of the
  // drawer's checkout button or the menu.
  const [cartOpen, setCartOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const overlayOpen = cartOpen || navOpen;
  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleCart = (event: Event) => {
      setCartOpen((event as CustomEvent<CartStateChange>).detail.open);
    };
    const handleNav = (event: Event) => {
      setNavOpen((event as CustomEvent<{ open: boolean }>).detail.open);
    };
    window.addEventListener(CART_STATE_EVENT, handleCart);
    window.addEventListener(NAV_STATE_EVENT, handleNav);
    return () => {
      window.removeEventListener(CART_STATE_EVENT, handleCart);
      window.removeEventListener(NAV_STATE_EVENT, handleNav);
    };
  }, []);

  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [designFile, setDesignFile] = useState<File | null>(null);
  // Object URL for rendering a live thumbnail of a selected raster design file
  // (PNG/JPG). Null for non-previewable formats (PDF/AI/EPS) or no file.
  // Created + revoked in an effect keyed on the file so we never leak URLs.
  const [designPreviewUrl, setDesignPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!designFile || !designFile.type.startsWith("image/")) {
      setDesignPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(designFile);
    setDesignPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [designFile]);
  // Uppercase extension label for the non-image thumbnail placeholder badge.
  const designExtension = useMemo(() => {
    if (!designFile) return "";
    const dot = designFile.name.lastIndexOf(".");
    return dot >= 0 ? designFile.name.slice(dot + 1).toUpperCase() : "FILE";
  }, [designFile]);

  // Which configurator steps this flag actually offers — so we only require a
  // selection for steps that are rendered (a flag with no configurations
  // shouldn't be blocked on "configuration").
  const [available, setAvailable] = useState({
    model: false,
    material: false,
    size: false,
    pricing: false,
    configuration: false,
  });
  useEffect(() => {
    setAvailable({
      model: !!document.querySelector(".model-option:not(.material-option)"),
      material: !!document.querySelector(".material-option"),
      size: !!document.querySelector(".spec-option"),
      pricing: !!document.querySelector(
        '.spec-quantity-pricing-option[data-fc-type="pricing"]',
      ),
      configuration: !!document.querySelector(".config-options"),
    });
  }, []);

  useEffect(() => {
    // Accessories report their own quantity via a window event (see
    // AccessoryCard). Each is priced flat (price × qty), independent of the
    // flag count. quantity 0 removes the accessory; any positive value
    // inserts/updates it.
    const handleAccessory = (event: Event) => {
      const { id, name, price, image, quantity } = (
        event as CustomEvent<AccessoryChange>
      ).detail;
      setAccessories((cur) => {
        if (quantity <= 0) return cur.filter((a) => a.id !== id);
        if (cur.some((a) => a.id === id)) {
          return cur.map((a) => (a.id === id ? { ...a, quantity } : a));
        }
        return [...cur, { type: "accessory", id, name, price, image, quantity }];
      });
    };
    window.addEventListener(ACCESSORY_EVENT, handleAccessory);

    // The configurator gates Finishing options by size (Mast: Clips + Grommets
    // need 100×150 cm+). When the chosen size drops a currently-selected
    // finishing, the configurator removes its `.selected` and fires this event —
    // clear the matching `configuration` state so a stale finishing can't reach
    // the cart / Intervlag finishing map. See Configurator's syncFinishing.
    const handleConfigReset = () => setConfiguration(null);
    window.addEventListener(CONFIG_RESET_EVENT, handleConfigReset);

    const handleClick = (event: Event) => {
      const target = event.target as HTMLElement | null;

      const el = target?.closest<HTMLElement>("[data-fc-option]");
      if (!el) return;
      // Ignore clicks inside the widget/modal itself.
      if (widgetRef.current && widgetRef.current.contains(el)) return;

      const type = el.getAttribute("data-fc-type") as OptionType | null;
      const id = el.getAttribute("data-fc-id");
      const name = el.getAttribute("data-fc-name") ?? "";
      if (!type || !id) return;

      const price = parsePrice(el.getAttribute("data-fc-price"));
      const quantity = parseQuantity(el.getAttribute("data-fc-quantity"));
      const image = el.getAttribute("data-fc-image") ?? undefined;
      const option: OptionData = { type, id, name, price, quantity, image };

      if (type === "model") setModel(option);
      else if (type === "material") {
        setMaterial(option);
        // Rect flags (Mast, Vertical): material does NOT auto-pick a route. The
        // user chooses a production route per material (see rect-flags.ts).
        // Clear any stale route so pricing stays "—" until one is picked.
        if (getRectConfig(flagSlug)) {
          setDelivery({ type: "delivery", id: "", name: "", price: 0 });
        }
        // Material drives the Delivery Routing step:
        //  - Hemptex® → always 3 weeks NL Hemptex production, no surcharge.
        //    Reuses the existing "standard" delivery id so downstream
        //    backend routing (Intervlag XML, Stripe webhook) still works.
        //  - CiCLO® → user picks between Interflag NL (5 days, +€15) and
        //    Chinese (3 weeks, free). Reset to the cost-effective default
        //    so a stale Hemptex override doesn't carry over.
        else if (id === "hemptex") {
          setDelivery({
            type: "delivery",
            id: "standard",
            name: "3 Weeks – Hemptex NL Production",
            price: 0,
          });
        } else if (id === "ciclo") {
          setDelivery({
            type: "delivery",
            id: "standard",
            name: "3 Weeks – Chinese Production",
            price: 0,
          });
        }
      } else if (type === "size") setSize(option);
      else if (type === "pricing") setPricing(option);
      else if (type === "configuration") setConfiguration(option);
      // Accessories are handled by the window-event listener above.
      else if (type === "delivery") {
        setDelivery(option);
      } else if (type === "design") {
        // Single-toggle: clicking the same design tile twice clears it.
        setDesignService((cur) => (cur?.id === id ? null : option));
      }
    };
    document.addEventListener("click", handleClick);

    // Custom Quantity submit handler: read the input, find the best
    // matching tier price, and synthesize a pricing selection so the
    // floating widget + modal totals stay in sync.
    const handleCustomQuantity = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const btn = target?.closest<HTMLElement>(".quantity-submit");
      if (!btn) return;
      event.preventDefault();
      event.stopPropagation();
      const customRoot = btn.closest("#custom-quantity") as HTMLElement | null;
      if (!customRoot) return;
      const input = customRoot.querySelector<HTMLInputElement>(".quantity-input");
      const raw = input?.value?.trim() ?? "";
      const qty = parseInt(raw.replace(/\D/g, ""), 10);
      if (!qty || qty < 1) {
        input?.focus();
        return;
      }
      // Pick the per-unit price from the closest matching pre-set tier
      // (largest tier whose quantity ≤ qty); fall back to the first tier
      // (1x) when qty is smaller than any pre-set.
      const tiers = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.spec-quantity-pricing-option[data-fc-type="pricing"]',
        ),
      )
        .map((el) => ({
          quantity: parseQuantity(el.getAttribute("data-fc-quantity")),
          price: parsePrice(el.getAttribute("data-fc-price")),
        }))
        .filter((t) => t.quantity > 0)
        .sort((a, b) => a.quantity - b.quantity);
      let unitPrice = tiers[0]?.price ?? 0;
      for (const t of tiers) {
        if (qty >= t.quantity) unitPrice = t.price;
      }
      setPricing({
        type: "pricing",
        id: `custom-${qty}`,
        name: `${qty}x (custom)`,
        price: unitPrice,
        quantity: qty,
      });
    };
    document.addEventListener("click", handleCustomQuantity, true);

    return () => {
      window.removeEventListener(ACCESSORY_EVENT, handleAccessory);
      window.removeEventListener(CONFIG_RESET_EVENT, handleConfigReset);
      document.removeEventListener("click", handleClick);
      document.removeEventListener("click", handleCustomQuantity, true);
    };
  }, []);

  // Broadcast the chosen flag quantity so accessory cards can auto-match it.
  // Fires on mount (with qty 0) and on every pricing change — tier click or
  // custom-quantity submit.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const detail: FlagQtyChange = { quantity: pricing?.quantity ?? 0 };
    window.dispatchEvent(new CustomEvent(FLAG_QTY_EVENT, { detail }));
  }, [pricing?.quantity]);

  // Any configuration change un-dismisses the widget. After add-to-cart we
  // don't reset the selections, so this won't fire until the shopper actually
  // tweaks something for the next flag — exactly when the bar should return.
  useEffect(() => {
    setDismissed(false);
  }, [model, material, size, pricing, configuration, accessories, designService]);

  const quantity = pricing?.quantity ?? 0;
  const perFlag = pricing?.price ?? 0;
  // Accessories carry their own quantity (auto-synced to the flag quantity
  // when a tier is picked — see FLAG_QTY_EVENT). Each accessory line is
  // price × its own quantity, so for 10 flags + 1 selected accessory the
  // accessory contributes price × 10 to the subtotal.
  const accessoriesTotal = accessories.reduce(
    (sum, a) => sum + a.price * (a.quantity ?? 1),
    0,
  );
  const accessoriesCount = accessories.reduce(
    (sum, a) => sum + (a.quantity ?? 1),
    0,
  );
  const configPrice = configuration?.price ?? 0;
  // Delivery routing no longer carries a flat surcharge — the cost
  // difference between Interflag NL and Chinese production is already
  // baked into the per-piece prices from the PDF modules. Kept here as
  // 0 for back-compat with the cart line schema + Stripe metadata.
  const deliveryPrice = 0;
  const designPrice = designService?.price ?? 0;
  // Subtotal = flags (× qty) + accessories (× qty) + configuration + design.
  const flagsSubtotal = quantity > 0 ? quantity * perFlag + configPrice : 0;
  const subtotal = flagsSubtotal + accessoriesTotal + designPrice;
  // Total matches subtotal — no shipping/delivery surcharge.
  const total = subtotal;
  const itemCount = quantity * 1 + accessoriesCount;
  const planetDonation = total * 0.01;

  // Required selections before the user can move to the order summary. Only
  // steps the flag actually offers are required (Accessories + Design stay
  // optional). Delivery always has a sensible default, so it's never blocking.
  const missingSelections = useMemo(() => {
    const missing: string[] = [];
    if (available.model && !model) missing.push("a model");
    if (available.material && !material) missing.push("a material");
    if (available.size && !size) missing.push("a size");
    if (available.pricing && quantity <= 0) missing.push("a quantity");
    if (available.configuration && !configuration)
      missing.push("a configuration");
    return missing;
  }, [available, model, material, size, quantity, configuration]);
  const canProceed = missingSelections.length === 0;

  // "a model, a size and a quantity"
  const formatMissing = (items: string[]): string => {
    if (items.length <= 1) return items[0] ?? "";
    return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  };

  // Build a clip-path polygon with `teeth` triangle teeth on the bottom
  // edge so the purple order panel ends in a torn-ticket shape.
  const ZIGZAG_TEETH = 22;
  const ZIGZAG_DEPTH = 10; // px
  const zigzagClipPath = useMemo(() => {
    const points: string[] = ["0% 0%", "100% 0%", `100% calc(100% - ${ZIGZAG_DEPTH}px)`];
    for (let i = ZIGZAG_TEETH; i >= 1; i--) {
      const tip = (((i - 0.5) / ZIGZAG_TEETH) * 100).toFixed(3);
      const valley = (((i - 1) / ZIGZAG_TEETH) * 100).toFixed(3);
      points.push(`${tip}% 100%`);
      points.push(`${valley}% calc(100% - ${ZIGZAG_DEPTH}px)`);
    }
    return `polygon(${points.join(", ")})`;
  }, []);

  const handleNextStep = () => {
    if (!canProceed) {
      // Required steps aren't configured yet — tell the user exactly what's
      // missing instead of opening an incomplete summary.
      setSubmitMessage(`Please select ${formatMissing(missingSelections)}.`);
      return;
    }
    setSubmitMessage(null);
    setModalOpen(true);
  };

  const handleAddToCart = async () => {
    if (submitting) return;
    if (!pricing || quantity <= 0) {
      setSubmitMessage("Please select a quantity tier first.");
      return;
    }
    setSubmitting(true);
    setSubmitMessage(null);
    try {
      let design: CustomCartItem["design"] = null;
      if (designFile) {
        const form = new FormData();
        form.append("design", designFile, designFile.name);
        const res = await fetch("/api/upload-design", {
          method: "POST",
          body: form,
        });
        if (!res.ok) {
          const { error } = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(error || `Upload failed (${res.status})`);
        }
        const data = (await res.json()) as { url: string; name: string };
        design = { url: data.url, name: data.name };
      }

      // Snapshot per-unit price for Stripe; flat fees (config + design) are
      // absorbed into unit so the Stripe total exactly matches the cart total
      // shown to the user.
      const unitPrice = quantity > 0 ? total / quantity : total;

      // Resolve catalog SKU + per-flag weight for Beach Flag variants.
      // Non-beach custom flags (shape/size unrecognised) leave both null —
      // cart line still works, just without a SKU chip or weight annotation.
      // See skills/skuSetup.md and skills/unit_measurement.md.
      let catalogSku: string | null;
      let weightGrams: number | null;
      const rect = getRectConfig(flagSlug);
      if (rect) {
        // Rect flags (Mast, Vertical): SKU + weight come from the route
        // (material+delivery) × size.
        const rectSize = rect.toSize(size?.name ?? null);
        const rectRoute = rect.resolveRoute(
          material?.id ?? null,
          delivery?.id ?? null,
        );
        catalogSku =
          rectRoute && rectSize ? rect.skuFor(rectRoute, rectSize) : null;
        weightGrams =
          rectRoute && rectSize ? rect.weightFor(rectRoute, rectSize) : null;
      } else {
        const shape = toShape(model?.name);
        const sizeKey = toSize(size?.name);
        catalogSku =
          shape && sizeKey
            ? buildCatalogSku({ family: "beach", shape, size: sizeKey })
            : null;
        weightGrams =
          shape && sizeKey ? BEACH_FLAG_WEIGHTS_GRAMS[shape][sizeKey] : null;
      }

      addCustomItem({
        flagSlug,
        flagName,
        imageUrl: readPreviewImage(),
        currency: "EUR",
        quantity,
        selections: {
          model: toCartOption(model),
          material: toCartOption(material),
          size: toCartOption(size),
          pricing: toCartOption(pricing),
          configuration: toCartOption(configuration),
          accessories: accessories.map((a) => toCartOption(a)!).filter(Boolean),
          delivery: toCartOption(delivery)!,
          designService: toCartOption(designService),
        },
        totals: {
          perFlag,
          accessoriesTotal,
          configPrice,
          deliveryPrice,
          designPrice,
          subtotal,
          total,
        },
        unitPrice: Math.round(unitPrice * 100) / 100,
        design,
        catalogSku,
        weightGrams,
      });

      setModalOpen(false);
      setDesignFile(null);
      setDismissed(true);
      openCart();
    } catch (err) {
      setSubmitMessage(
        err instanceof Error
          ? `Couldn't add to cart: ${err.message}`
          : "Couldn't add to cart. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const summaryChip = useMemo(() => {
    const left = [model?.name, configuration?.name].filter(Boolean).join("");
    const right = size?.name;
    return [left, right].filter(Boolean).join(" + ");
  }, [model, configuration, size]);

  return (
    <div ref={widgetRef}>
      {/* Floating widget — slim single row, pinned bottom-right. Inline styles
          override the Webflow `.next-step` column layout + bottom-left anchor so
          it stays compact and clear of the flag preview. Hidden after add-to-cart
          (see `dismissed`). The button keeps its Webflow look (orange bg + white
          text from `.next-step-button` / `.text-block-35`) — only the surrounding
          layout, hierarchy and motion are styled here. */}
      <style>{`
        @keyframes qw-rise {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .qw-bar {
          animation: qw-rise 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
          box-shadow: 0 1px 2px rgba(40, 30, 20, 0.04),
                      0 12px 28px -10px rgba(40, 30, 20, 0.22);
          transition: box-shadow 0.25s ease, transform 0.25s ease;
        }
        .qw-bar:hover {
          transform: translateY(-2px);
          box-shadow: 0 2px 4px rgba(40, 30, 20, 0.05),
                      0 18px 40px -12px rgba(40, 30, 20, 0.30);
        }
        .qw-cta {
          transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease;
          box-shadow: 0 6px 16px -6px rgba(228, 121, 68, 0.6);
        }
        .qw-cta[data-ready="true"]:hover { transform: translateY(-1px); filter: brightness(1.04); }
        .qw-cta[data-ready="true"]:active { transform: translateY(0); }
        .qw-cta[data-ready="true"]:hover .qw-arrow { transform: translateX(3px); }
        .qw-arrow { transition: transform 0.18s ease; }
      `}</style>
      {/* Positioning layer — owns the fixed bottom-right anchor and the
          slide-away when the cart drawer opens. Kept separate from the inner
          `.qw-bar` card so the card's entrance + hover transforms don't fight
          this layer's hide transform. */}
      <div
        style={{
          position: "fixed",
          inset: "auto 2% 2% auto",
          zIndex: 101,
          display: dismissed ? "none" : "block",
          transform: overlayOpen ? "translateY(180%)" : "translateY(0)",
          opacity: overlayOpen ? 0 : 1,
          pointerEvents: overlayOpen ? "none" : "auto",
          transition:
            "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease",
        }}
      >
      <div
        className="next-step qw-bar"
        style={{
          position: "relative",
          inset: "auto",
          flexFlow: "row",
          alignItems: "center",
          columnGap: 16,
          padding: "10px 10px 10px 20px",
          borderRadius: 16,
          maxWidth: "min(94vw, 600px)",
          display: "flex",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: "#b3a79d",
              whiteSpace: "nowrap",
            }}
          >
            {flagName}
          </span>
          <div
            className="item-list"
            title={summaryChip || "Pick your options to see a price"}
            style={{
              fontSize: 14,
              fontWeight: 600,
              lineHeight: 1.2,
              color: summaryChip ? "#5757db" : "#a99e95",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              maxWidth: 190,
            }}
          >
            {summaryChip || "Choose your options"}
          </div>
        </div>

        <span
          aria-hidden
          style={{
            width: 1,
            height: 34,
            background:
              "linear-gradient(to bottom, transparent, #e7e2da 22%, #e7e2da 78%, transparent)",
            flex: "none",
          }}
        />

        <div
          className="text-block-36"
          style={{
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 1,
            border: "none",
            whiteSpace: "nowrap",
          }}
        >
          <strong
            className="total-price"
            style={{ fontSize: 20, fontWeight: 700, color: "#5757db", lineHeight: 1.1 }}
          >
            {formatEuro(total)}
          </strong>
          <span style={{ fontSize: 11.5, color: "#9c8f86", fontWeight: 500 }}>
            <span className="total-items">{itemCount}</span>
            {itemCount === 1 ? " item" : " items"} · excl. VAT
          </span>
        </div>

        <div
          className="next-step-button qw-cta"
          role="button"
          tabIndex={0}
          aria-disabled={!canProceed}
          data-ready={canProceed}
          title={
            canProceed
              ? "Review your order"
              : "Complete the required selections to continue"
          }
          onClick={handleNextStep}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") handleNextStep();
          }}
          style={{
            padding: "12px 22px",
            borderRadius: 12,
            flex: "none",
            cursor: canProceed ? "pointer" : "not-allowed",
            opacity: canProceed ? 1 : 0.5,
          }}
        >
          <div className="text-block-35" style={{ fontSize: 14 }}>
            Next Step
          </div>
          <span
            className="qw-arrow"
            aria-hidden
            style={{ color: "#fff", fontWeight: 700, display: "inline-block" }}
          >
            →
          </span>
        </div>

        {submitMessage && !modalOpen && (
          <div
            role="alert"
            aria-live="polite"
            style={{
              position: "absolute",
              bottom: "100%",
              right: 0,
              marginBottom: 10,
              fontSize: 12,
              color: "#c0392b",
              background: "#fff",
              border: "1px solid #f0c0b8",
              borderRadius: 10,
              padding: "8px 12px",
              maxWidth: 280,
              boxShadow: "0 8px 24px -8px rgba(0,0,0,0.18)",
            }}
          >
            {submitMessage}
          </div>
        )}
      </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div
          className="submit-container"
          onClick={() => setModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(20,20,20,0.35)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            className="submit-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ position: "relative", maxHeight: "92vh", overflow: "auto" }}
          >
            <div
              className="div-block-20"
              style={{
                background: "#1a1a1a",
                padding: "16px 24px",
                borderTopLeftRadius: 10,
                borderTopRightRadius: 10,
              }}
            >
              <div
                className="div-block-21"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                }}
              >
                <a
                  className="brand_link w-nav-brand"
                  href="/"
                  style={{ display: "inline-flex", alignItems: "center" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/690720ccd8473b6eae9988d4_Better%20flags%20logo.svg"
                    alt="Better Flags"
                    loading="lazy"
                    style={{ height: 56, width: "auto" }}
                  />
                </a>
                <div
                  className="close-modal"
                  role="button"
                  tabIndex={0}
                  onClick={() => setModalOpen(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ")
                      setModalOpen(false);
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <div className="close">
                    <strong className="bold-text-7" style={{ color: "#fff" }}>
                      X
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="order-container">
              <div
                className="order-detail"
                style={{
                  paddingBottom: 28 + ZIGZAG_DEPTH,
                  clipPath: zigzagClipPath,
                  WebkitClipPath: zigzagClipPath,
                  borderRadius: 10,
                }}
              >
                <div
                  className="text-block-41"
                  style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}
                >
                  Order Summary
                </div>

                <div className="item-box">
                  <div className="item-container">
                    <div className="text-block-42">Model</div>
                    <div className="model-item">{model?.name ?? "—"}</div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Material</div>
                    <div className="model-item">{material?.name ?? "—"}</div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Size</div>
                    <div className="size-item">{size?.name ?? "—"}</div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Configuration</div>
                    <div className="configuration-item">
                      {configuration?.name ?? "Flag Only"}
                    </div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Quantity</div>
                    <div className="quantity-item">
                      {quantity > 0 ? `${quantity}x` : "—"}
                    </div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Delivery</div>
                    <div className="quantity-item">{delivery.name}</div>
                  </div>
                  {designService && (
                    <div className="item-container">
                      <div className="text-block-42">Design Service</div>
                      <div className="quantity-item">
                        {designService.name} (+
                        {formatEuro(designService.price)})
                      </div>
                    </div>
                  )}
                </div>

                {accessories.length > 0 && (
                  <div
                    className="accesories-box"
                    style={{ marginTop: 12 }}
                  >
                    <div className="item-container">
                      <div className="text-block-42">Accessories:</div>
                    </div>
                    {accessories.map((a) => (
                      <div
                        key={a.id}
                        className="accesories-list-container"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "6px 0",
                        }}
                      >
                        {a.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={a.image}
                            alt=""
                            width={50}
                            height={50}
                            loading="lazy"
                            className="accessories-image-selected"
                            style={{
                              background: "#fff",
                              borderRadius: 6,
                              objectFit: "contain",
                            }}
                          />
                        )}
                        <div
                          className="accesories-item"
                          style={{ color: "#fff", fontSize: 14 }}
                        >
                          {a.name} x{a.quantity ?? 1}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="item-details">
                  <div className="item-detail-box">
                    <div className="text-block-42">Subtotal</div>
                    <div className="subotal-price">{formatEuro(subtotal)}</div>
                  </div>
                  <div className="item-detail-box">
                    <div className="text-block-45">Total</div>
                    <div className="total-overlall-price">
                      {formatEuro(total)}
                    </div>
                  </div>
                  <div className="text-block-44">excl. VAT</div>
                </div>

                <div
                  className="_1--planet-logo"
                  style={{
                    marginTop: 14,
                    color: "#fff",
                    textAlign: "center",
                    fontSize: 13,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div className="text-block-46">
                    <em>1% donation to planet earth &quot;</em>
                    <strong className="_1percentoftotal">
                      <em>{formatEuro(planetDonation)}</em>
                    </strong>
                    <em>&quot;</em>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/695deb4b274d6e234b5a664f_Logo.svg"
                    alt="1% For The Planet"
                    loading="lazy"
                    style={{ width: 130, height: "auto" }}
                  />
                </div>
              </div>

              <div className="customer-form">
                <form
                  name="bf-quote-design-form"
                  data-name="BF Quote Design Form"
                  method="get"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddToCart();
                  }}
                >
                  <label htmlFor="qw-design" className="field-label-6">
                    Upload Your Design (optional)
                  </label>
                  <label className="upload-file" style={{ cursor: "pointer" }}>
                    <div className="uploaded-file">
                      {designFile ? "Change file" : "Click to upload design file"}
                    </div>
                    <input
                      id="qw-design"
                      name="design"
                      type="file"
                      accept=".pdf,.ai,.eps,.png,.jpg,.jpeg"
                      hidden
                      onChange={(e) =>
                        setDesignFile(e.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                  {designFile && (
                    // Selected-file preview — mirrors the accessory thumbnail
                    // treatment (50×50, #fff bg, 6px radius, contain). Raster
                    // files render a live image; PDF/AI/EPS show an extension
                    // badge in the same slot.
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 10,
                      }}
                    >
                      {designPreviewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={designPreviewUrl}
                          alt={designFile.name}
                          width={50}
                          height={50}
                          className="accessories-image-selected"
                          style={{
                            background: "#fff",
                            borderRadius: 6,
                            objectFit: "contain",
                            flex: "none",
                          }}
                        />
                      ) : (
                        <div
                          aria-hidden
                          style={{
                            width: 50,
                            height: 50,
                            background: "#fff",
                            borderRadius: 6,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: "0.02em",
                            color: "#5757db",
                            flex: "none",
                          }}
                        >
                          {designExtension}
                        </div>
                      )}
                      <div
                        style={{
                          minWidth: 0,
                          flex: 1,
                          fontSize: 14,
                          color: "#111",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={designFile.name}
                      >
                        {designFile.name}
                      </div>
                      <button
                        type="button"
                        aria-label="Remove design file"
                        title="Remove design file"
                        onClick={() => setDesignFile(null)}
                        style={{
                          flex: "none",
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          border: "none",
                          background: "rgba(255,255,255,0.15)",
                          color: "#fff",
                          fontSize: 14,
                          lineHeight: 1,
                          cursor: "pointer",
                        }}
                      >
                        ×
                      </button>
                    </div>
                  )}
                  <div className="text-block-38">
                    Accepted formats: PDF, AI, EPS, PNG, JPG. You can also
                    upload later when checking out.
                  </div>
                  <div className="submit-buttons">
                    <div
                      className="keep-shopping"
                      role="button"
                      tabIndex={0}
                      onClick={() => setModalOpen(false)}
                      style={{ cursor: "pointer" }}
                    >
                      <div>Keep Shopping</div>
                    </div>
                    <input
                      type="submit"
                      className="submit-button w-button"
                      value={submitting ? "Adding…" : "Add to Cart"}
                      disabled={submitting}
                    />
                  </div>
                  {submitMessage && (
                    <div
                      role="alert"
                      aria-live="polite"
                      style={{
                        marginTop: 12,
                        fontSize: 13,
                        color: "#c0392b",
                      }}
                    >
                      {submitMessage}
                    </div>
                  )}
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
