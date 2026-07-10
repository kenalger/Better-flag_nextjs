"use client";

import { useEffect, useRef } from "react";
import {
  resolveModule,
  toShape,
  toSize,
  getTierPrice,
  type ModuleKey,
} from "@/lib/pricing-modules";
import { getRectConfig } from "@/lib/rect-flags";
import { ACCESSORY_EVENT, type AccessoryChange } from "./AccessoryCard";

/**
 * Fired when a currently-selected Finishing option is gated out by a size
 * change (e.g. picking Grommets at 200x300, then switching to 30x45). The
 * QuoteWidget listens for this and clears its `configuration` state so the
 * now-invalid finishing never flows into the Intervlag finishing map. Mirrors
 * the window-CustomEvent pattern already used for ACCESSORY_EVENT / FLAG_QTY_EVENT.
 */
export const CONFIG_RESET_EVENT = "bf:config-reset";

/**
 * Client island that wires up the configurator interactions:
 * - single-select highlight on .model-option / .spec-option /
 *   .spec-quantity-pricing-option / .config-options
 * - single-toggle on .design-option
 * - image gallery: clicking a .more-image swaps the .image-container background
 *   and shows prev/next arrows when more than one thumb exists
 *
 * Mirrors the inline scripts on https://betterflags.eu/custom-flags/<slug>.
 */
export default function Configurator({
  children,
  slug,
}: {
  children: React.ReactNode;
  slug?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    // Rectangular flags (Mast Flags, Vertical Banners) use a size+route pricing
    // engine with no model step — see src/lib/rect-flags.ts. Detect via the
    // data-flag-slug attr set below; null for every other (DB-driven) flag.
    const rect = getRectConfig(root.getAttribute("data-flag-slug"));

    const cleanups: Array<() => void> = [];

    // `groupRoot` scopes the single-select to the whole configurator instead
    // of the option's direct parent. Needed for the quantity tiers, where the
    // preset cards live in `.collection-list-8` but `#custom-quantity` is a
    // sibling one level up — otherwise selecting a preset can't clear the
    // custom card's highlight (and vice-versa), leaving two cards "selected".
    function bindSingleSelect(selector: string, groupRoot = false) {
      const nodes = root!.querySelectorAll<HTMLElement>(selector);
      nodes.forEach((option) => {
        const handler = () => {
          const parent = groupRoot
            ? root!
            : option.parentElement ??
              (option.closest(selector) as HTMLElement | null);
          if (!parent) return;
          parent
            .querySelectorAll<HTMLElement>(selector)
            .forEach((sib) => sib.classList.remove("selected"));
          option.classList.add("selected");
        };
        option.addEventListener("click", handler);
        cleanups.push(() => option.removeEventListener("click", handler));
      });
    }

    function bindSingleToggle(selector: string) {
      const nodes = root!.querySelectorAll<HTMLElement>(selector);
      nodes.forEach((option) => {
        const handler = () => {
          const wasSelected = option.classList.contains("selected");
          const parent = option.parentElement;
          parent
            ?.querySelectorAll<HTMLElement>(selector)
            .forEach((sib) => sib.classList.remove("selected"));
          if (!wasSelected) option.classList.add("selected");
        };
        option.addEventListener("click", handler);
        cleanups.push(() => option.removeEventListener("click", handler));
      });
    }

    bindSingleSelect(".model-option");
    bindSingleSelect(".spec-option");
    bindSingleSelect(".spec-quantity-pricing-option", true);
    bindSingleSelect(".config-options");
    bindSingleSelect(".bf-dopt");
    bindSingleToggle(".design-option");

    // Custom Quantity input + Submit are only shown while that card is the
    // active quantity selection. A CSS rule covers this, but Webflow's
    // `.w-form` handling can re-reveal the box, so we also enforce it with an
    // inline style (which always wins) keyed off the `.selected` state.
    const customQty = root.querySelector<HTMLElement>("#custom-quantity");
    const customBox = customQty?.querySelector<HTMLElement>(".custom-box");
    if (customQty && customBox) {
      const syncCustomBox = () => {
        customBox.style.display = customQty.classList.contains("selected")
          ? "flex"
          : "none";
      };
      syncCustomBox();
      root
        .querySelectorAll<HTMLElement>(".spec-quantity-pricing-option")
        .forEach((opt) => {
          // Defer so bindSingleSelect has updated `.selected` first.
          const handler = () => queueMicrotask(syncCustomBox);
          opt.addEventListener("click", handler);
          cleanups.push(() => opt.removeEventListener("click", handler));
        });
    }

    // Material Select → Delivery Routing reveal:
    //  - Hemptex® locks delivery to 3 weeks (NL) and hides the routing step.
    //  - CiCLO® reveals the routing step so the user can pick.
    // Default to hidden until the user picks a material. The QuoteWidget owns
    // the delivery state in React — here we only toggle DOM visibility.
    const deliverySection =
      root.querySelector<HTMLElement>("#deliverySection");
    if (deliverySection) {
      if (rect) {
        // Rect flags show the routing step for BOTH materials; keep the step
        // visible but hide every route card until a material is chosen.
        deliverySection.classList.remove("is-hidden");
        deliverySection
          .querySelectorAll<HTMLElement>(".bf-dopt")
          .forEach((c) => {
            c.style.display = "none";
          });
      } else {
        deliverySection.classList.add("is-hidden");
      }
    }
    root
      .querySelectorAll<HTMLElement>(".material-option")
      .forEach((option) => {
        const handler = () => {
          if (!deliverySection) return;
          const id = option.getAttribute("data-fc-id");
          if (rect) {
            // Never hide the routing step for rect flags — instead reveal only
            // the routes for the chosen material and drop any stale selection
            // from the other material's routes.
            deliverySection.classList.remove("is-hidden");
            deliverySection
              .querySelectorAll<HTMLElement>(".bf-dopt")
              .forEach((card) => {
                const show = card.getAttribute("data-delivery") === id;
                card.style.display = show ? "" : "none";
                if (!show) card.classList.remove("selected");
              });
            return;
          }
          if (id === "ciclo") {
            deliverySection.classList.remove("is-hidden");
          } else {
            deliverySection.classList.add("is-hidden");
            // Clear any prior delivery selection so re-entering CiCLO starts
            // fresh (the cost-effective card retains its bf-dsel default look).
            deliverySection
              .querySelectorAll<HTMLElement>(".bf-dopt.selected")
              .forEach((el) => el.classList.remove("selected"));
          }
        };
        option.addEventListener("click", handler);
        cleanups.push(() => option.removeEventListener("click", handler));
      });

    // ----- Dynamic pricing sync ----------------------------------------------
    //  Prices on the quantity tier cards reflect the price module determined
    //  by (material, delivery routing) × (model, size). When any of these
    //  change, rewrite each tier card's data-fc-price + visible price so the
    //  QuoteWidget (which reads `data-fc-price` on click) and the custom
    //  quantity computation both pick up the right number.
    //
    //  The original DB prices stay in place as the fallback (we cache them
    //  on first sync so we can restore on reset).
    const tierCards = Array.from(
      root.querySelectorAll<HTMLElement>(
        '.spec-quantity-pricing-option[data-fc-type="pricing"]',
      ),
    );

    const formatEuro = (n: number) =>
      `€${n.toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const readSelectedAttr = (
      selector: string,
      attr: string,
    ): string | null => {
      const el = root!.querySelector<HTMLElement>(`${selector}.selected`);
      return el?.getAttribute(attr) ?? null;
    };

    // ----- Step 5 (Finishing) size-gating (rect flags) -----------------------
    //  Some finishing options are only offered above a minimum size (Mast:
    //  Clips + Grommets at 100×150 cm and above, tagged with `data-fc-min-size`
    //  in the markup). Hide a card when the chosen size sits below its minimum;
    //  show all options until a size is picked. Generic — driven entirely by the
    //  data attribute, with no slug-specific knowledge here. No-op for finishing
    //  steps without min-size gates (e.g. Vertical Banner renders none).
    const syncFinishing = () => {
      if (!rect) return;
      const sizeId = readSelectedAttr(".spec-option", "data-fc-id");
      const sizeIdx = sizeId ? rect.sizes.indexOf(sizeId) : -1;
      root!
        .querySelectorAll<HTMLElement>(
          '.config-options[data-fc-type="configuration"]',
        )
        .forEach((card) => {
          const minSize = card.getAttribute("data-fc-min-size");
          if (!minSize) return; // ungated (e.g. Rope & Loop) — always visible
          const minIdx = rect.sizes.indexOf(minSize);
          // Before any size is chosen (sizeIdx < 0) keep every option visible.
          const gatedOut = sizeIdx >= 0 && minIdx >= 0 && sizeIdx < minIdx;
          card.style.display = gatedOut ? "none" : "";
          if (gatedOut && card.classList.contains("selected")) {
            // Drop the now-invalid selection from the DOM and tell the
            // QuoteWidget to clear its `configuration` state (single-select,
            // so at most one card is ever selected → one event).
            card.classList.remove("selected");
            window.dispatchEvent(new CustomEvent(CONFIG_RESET_EVENT));
          }
        });
    };

    // ----- Step "Select Size" route-gating (rect flags) ----------------------
    //  A production route only carries the sizes priced for it in the spec
    //  (e.g. mast overseas/India Hemptex offers just 100×150 and 150×225 of the
    //  6 sizes). Hide the sizes a route can't fulfil so the customer can't pick
    //  a size that yields no price / an unclickable tier. Show every size until
    //  a route is resolved. Driven entirely by rect.sizesFor(route) — no
    //  slug-specific logic. Clears a now-invalid selected size so pricing falls
    //  back to "—" instead of stranding a stale, unpriced selection.
    const syncSizes = (route: string | null) => {
      if (!rect) return;
      const allowed = route ? new Set(rect.sizesFor(route)) : null;
      root!
        .querySelectorAll<HTMLElement>('.spec-option[data-fc-type="size"]')
        .forEach((card) => {
          const sizeId = card.getAttribute("data-fc-id");
          // Before a route is resolved (allowed === null) keep every size shown.
          const gatedOut = !!allowed && !!sizeId && !allowed.has(sizeId);
          card.style.display = gatedOut ? "none" : "";
          if (gatedOut && card.classList.contains("selected")) {
            card.classList.remove("selected");
          }
        });
    };

    const syncPrices = () => {
      // ----- Rectangular-flag branch: size + route (no model), route-aware ---
      if (rect) {
        const materialId = readSelectedAttr(".material-option", "data-fc-id");
        const deliveryId = readSelectedAttr(".bf-dopt", "data-fc-id");
        const route = rect.resolveRoute(materialId, deliveryId);
        // Gate the size cards to the resolved route BEFORE reading the selected
        // size — an invalidated size gets deselected here so pricing recomputes
        // against a valid (or empty) selection.
        syncSizes(route);
        // Re-gate the Finishing options on every size/route change (this branch
        // runs on mount and via the .spec-option sync triggers below).
        syncFinishing();
        const sizeId = readSelectedAttr(".spec-option", "data-fc-id");
        const sizeKey = rect.toSize(sizeId);
        const ready = !!(route && sizeKey);
        // Most routes use the standard ladder; a route flagged as the alt route
        // (e.g. mast overseas Hemptex, MOQ 100) uses the bulk tiers. Relabel the
        // same cards in place.
        const usesAlt = !!(rect.altRoute && route === rect.altRoute);
        const stdQ = rect.qtyTiers;
        const altQ = rect.altTiers ?? [];
        tierCards.forEach((card, i) => {
          const labelEl = card.querySelector<HTMLElement>(".quantityprice");
          const countEl = card.querySelector<HTMLElement>(".quantitycount");
          let qty = 0;
          if (usesAlt) {
            if (i < altQ.length) {
              qty = altQ[i];
              card.style.display = "";
            } else {
              card.style.display = "none";
              card.classList.remove("selected");
            }
          } else {
            qty = stdQ[i] ?? 0;
            card.style.display = "";
          }
          if (qty > 0) {
            card.setAttribute("data-fc-quantity", String(qty));
            card.setAttribute("data-fc-name", `${qty}x`);
            if (countEl) countEl.textContent = `${qty}x`;
          }
          const price =
            ready && qty > 0 && route && sizeKey
              ? rect.tierPrice(route, sizeKey, qty)
              : null;
          if (price !== null) {
            card.setAttribute("data-fc-price", price.toFixed(2));
            if (labelEl) labelEl.textContent = formatEuro(price);
            card.classList.remove("is-disabled");
          } else {
            card.removeAttribute("data-fc-price");
            if (labelEl) labelEl.textContent = "—";
            card.classList.add("is-disabled");
          }
        });
        const selectedTier = root!.querySelector<HTMLElement>(
          ".spec-quantity-pricing-option.selected:not(#custom-quantity)",
        );
        if (selectedTier && selectedTier.style.display !== "none") {
          selectedTier.dispatchEvent(
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          );
        }
        return;
      }

      const materialId = readSelectedAttr(".material-option", "data-fc-id");
      const deliveryId = readSelectedAttr(".bf-dopt", "data-fc-id");
      // Model = the selected `.model-option` that is NOT also a material card.
      const modelEl = Array.from(
        root!.querySelectorAll<HTMLElement>(".model-option.selected"),
      ).find((el) => !el.classList.contains("material-option"));
      const modelName = modelEl?.getAttribute("data-fc-name") ?? null;
      const sizeEl = root!.querySelector<HTMLElement>(
        ".spec-option.selected",
      );
      const sizeName = sizeEl?.getAttribute("data-fc-name") ?? null;
      const sizeMini =
        sizeEl?.querySelector<HTMLElement>(".actual-size")?.textContent ?? null;

      const moduleKey: ModuleKey | null = resolveModule(materialId, deliveryId);
      const shape = toShape(modelName);
      // Try name/mini-label matching first; fall back to ordinal position
      // (1st rendered size = small, 2nd = medium, 3rd = large) so DB labels
      // like "60x240cm" still resolve.
      let size = toSize(sizeName, sizeMini);
      if (!size && sizeEl) {
        const sizes = Array.from(
          root!.querySelectorAll<HTMLElement>(".spec-option"),
        );
        const idx = sizes.indexOf(sizeEl);
        if (idx === 0) size = "small";
        else if (idx === 1) size = "medium";
        else if (idx === 2) size = "large";
      }

      // Update each tier card. We only show a real price when ALL inputs
      // (material, routing-if-CiCLO, model shape, size) are known — otherwise
      // the card is shown disabled with no price so the customer doesn't
      // anchor on a stale or generic number.
      //
      // getTierPrice() snaps to the largest tier ≤ requested quantity so
      // non-canonical DB tiers (e.g. 3, 20) still resolve to a sensible
      // price from the PDF table.
      const ready = !!(moduleKey && shape && size);
      tierCards.forEach((card) => {
        const qty = parseInt(
          card.getAttribute("data-fc-quantity")?.match(/(\d+)/)?.[1] ?? "0",
          10,
        );
        const labelEl = card.querySelector<HTMLElement>(".quantityprice");

        const price =
          ready && qty > 0
            ? getTierPrice(moduleKey!, shape!, size!, qty)
            : null;

        if (price !== null) {
          card.setAttribute("data-fc-price", price.toFixed(2));
          if (labelEl) labelEl.textContent = formatEuro(price);
          card.classList.remove("is-disabled");
        } else {
          card.removeAttribute("data-fc-price");
          if (labelEl) labelEl.textContent = "—";
          card.classList.add("is-disabled");
        }
      });

      // If a tier is already selected, notify the QuoteWidget so it re-reads
      // the new price. A native click would also re-run the visual selector,
      // which is a no-op since `.selected` is already set.
      const selectedTier = root!.querySelector<HTMLElement>(
        ".spec-quantity-pricing-option.selected",
      );
      if (selectedTier) {
        selectedTier.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        );
      }
    };

    // Bind the sync to anything that can change a relevant input.
    const syncTriggers: HTMLElement[] = [
      ...Array.from(root.querySelectorAll<HTMLElement>(".material-option")),
      ...Array.from(root.querySelectorAll<HTMLElement>(".bf-dopt")),
      ...Array.from(root.querySelectorAll<HTMLElement>(".model-option")),
      ...Array.from(root.querySelectorAll<HTMLElement>(".spec-option")),
    ];
    syncTriggers.forEach((el) => {
      // Defer to the next microtask so the bindSingleSelect handler runs
      // first and `.selected` is up to date when we read it.
      const handler = () => queueMicrotask(syncPrices);
      el.addEventListener("click", handler);
      cleanups.push(() => el.removeEventListener("click", handler));
    });

    // Initial pass on mount: nothing is selected yet, so this immediately
    // greys out the tier cards and replaces server-rendered prices with "—"
    // until the customer has chosen model + material + (routing) + size.
    syncPrices();

    const imageContainer = root.querySelector<HTMLElement>(".image-container");
    const thumbs = Array.from(
      root.querySelectorAll<HTMLElement>(".more-image"),
    );
    if (imageContainer && thumbs.length > 0) {
      let idx = 0;
      const innerImg = imageContainer.querySelector<HTMLImageElement>("img");
      if (innerImg) innerImg.style.display = "none";

      const setMain = (src: string) => {
        imageContainer.style.backgroundImage = `url(${src})`;
        imageContainer.style.backgroundSize = "cover";
        imageContainer.style.backgroundPosition = "center";
        imageContainer.style.backgroundRepeat = "no-repeat";
      };
      const setActive = (n: number) => {
        idx = n;
        thumbs.forEach((t, i) => t.classList.toggle("is-active", i === n));
      };
      const getSrc = (el: HTMLElement): string => {
        const img =
          el.tagName === "IMG"
            ? (el as HTMLImageElement)
            : el.querySelector<HTMLImageElement>("img");
        return img?.src ?? img?.getAttribute("src") ?? "";
      };

      thumbs.forEach((thumb, i) => {
        thumb.style.cursor = "pointer";
        const handler = () => {
          const src = getSrc(thumb);
          if (src) setMain(src);
          setActive(i);
        };
        thumb.addEventListener("click", handler);
        cleanups.push(() => thumb.removeEventListener("click", handler));
      });

      if (thumbs.length > 1) {
        imageContainer.style.position = "relative";
        const arrowL = document.createElement("button");
        arrowL.className = "bf-arrow bf-arrow-l";
        arrowL.type = "button";
        arrowL.innerHTML = "&#8249;";
        const arrowR = document.createElement("button");
        arrowR.className = "bf-arrow bf-arrow-r";
        arrowR.type = "button";
        arrowR.innerHTML = "&#8250;";
        const navigate = (dir: number) => {
          let n = idx + dir;
          if (n < 0) n = thumbs.length - 1;
          if (n >= thumbs.length) n = 0;
          const src = getSrc(thumbs[n]);
          if (src) setMain(src);
          setActive(n);
        };
        const onPrev = (e: MouseEvent) => {
          e.stopPropagation();
          navigate(-1);
        };
        const onNext = (e: MouseEvent) => {
          e.stopPropagation();
          navigate(1);
        };
        arrowL.addEventListener("click", onPrev);
        arrowR.addEventListener("click", onNext);
        imageContainer.appendChild(arrowL);
        imageContainer.appendChild(arrowR);
        cleanups.push(() => {
          arrowL.removeEventListener("click", onPrev);
          arrowR.removeEventListener("click", onNext);
          arrowL.remove();
          arrowR.remove();
        });
      }
    }

    // Shipping / Returns accordion in section_product-feature
    const triggers = root.querySelectorAll<HTMLElement>(".show-detail");
    triggers.forEach((trigger) => {
      const handler = () => {
        const details =
          (trigger.parentElement?.querySelector(".details") as HTMLElement | null) ??
          (trigger.nextElementSibling as HTMLElement | null);
        trigger.classList.toggle("active");
        details?.classList.toggle("active");
      };
      trigger.addEventListener("click", handler);
      cleanups.push(() => trigger.removeEventListener("click", handler));
    });

    // ----- Step accordion (fold-by-steps) ------------------------------------
    //  Each server-rendered [data-step] section is wrapped in a collapsible
    //  .bf-step (clickable header + animated body). Behaviour:
    //   - Accordion: one step open at a time.
    //   - Auto-advance: making a single-select choice collapses the current
    //     step and opens the next *visible* one (skips the delivery step when
    //     it's hidden for Hemptex®).
    //   - Header shows a live summary of the chosen option + a ✓ once complete.
    //  Multi-select steps (Accessories) and the optional Design step never
    //  auto-advance.
    const stepEls = Array.from(
      root.querySelectorAll<HTMLElement>("[data-step]"),
    );
    if (stepEls.length > 0) {
      type Step = {
        type: string;
        wrapper: HTMLElement;
        head: HTMLButtonElement;
        numEl: HTMLElement;
        summaryEl: HTMLElement;
      };
      const steps: Step[] = [];
      // Accessory quantities arrive via a window CustomEvent (AccessoryCard's
      // React state — the source of truth at click time, since the
      // `.accessory-qty` DOM text lags one render behind and a card-tap toggle
      // doesn't match the onSelect click selector). Keyed by accessory id so a
      // later deselect (qty 0) correctly drops the total back down.
      const accessoryQtys = new Map<string, number>();
      const SINGLE_SELECT = new Set([
        "model",
        "material",
        "delivery",
        "size",
        "quantity",
        "configuration",
      ]);

      // Record each section's original DOM position *before* we move anything,
      // so the cleanup can put the markup back exactly as it was. Without this,
      // a remount (React Strict Mode in dev runs effects twice) would re-wrap
      // the already-wrapped sections, nesting the accordion inside itself.
      const originalPositions = stepEls.map((el) => ({
        el,
        parent: el.parentElement,
        next: el.nextSibling,
      }));

      // Move every step into one dedicated stack container. `.product-container`
      // is `display:flex; align-items:flex-start`, which sizes each child to its
      // own content width — the source of the uneven card widths. Our own
      // container stretches all cards to a single width and owns the gap token.
      const stepsContainer = document.createElement("div");
      stepsContainer.className = "bf-steps";
      stepEls[0].parentElement?.insertBefore(stepsContainer, stepEls[0]);

      // Unwrap on cleanup: move each section back to its original parent/position
      // (reverse order so recorded next-siblings are already restored) and drop
      // the generated container + wrappers. Keeps the effect idempotent across
      // remounts.
      cleanups.push(() => {
        for (let i = originalPositions.length - 1; i >= 0; i--) {
          const { el, parent, next } = originalPositions[i];
          parent?.insertBefore(el, next);
        }
        stepsContainer.remove();
      });

      stepEls.forEach((content, i) => {
        const type = content.getAttribute("data-step") ?? "";
        const title = content.getAttribute("data-step-title") ?? "";
        const headId = `bf-step-head-${i}`;
        const panelId = `bf-step-panel-${i}`;

        const wrapper = document.createElement("div");
        wrapper.className = "bf-step";

        // Heading > button is the ARIA APG accordion pattern: a real heading
        // for document structure, with a button as the interactive toggle.
        const heading = document.createElement("h3");
        heading.className = "bf-step-heading";

        const head = document.createElement("button");
        head.type = "button";
        head.className = "bf-step-head";
        head.id = headId;
        head.setAttribute("aria-controls", panelId);
        head.setAttribute("aria-expanded", "false");

        const numEl = document.createElement("span");
        numEl.className = "bf-step-num";
        numEl.setAttribute("aria-hidden", "true");

        const titles = document.createElement("span");
        titles.className = "bf-step-titles";
        const titleEl = document.createElement("span");
        titleEl.className = "bf-step-title";
        titleEl.textContent = title;
        const summaryEl = document.createElement("span");
        summaryEl.className = "bf-step-summary";
        titles.append(titleEl, summaryEl);

        // Right-aligned control column: flag icon that points right when
        // closed and flips to point left when open.
        const control = document.createElement("span");
        control.className = "bf-step-control";
        const chev = document.createElement("span");
        chev.className = "bf-step-chev";
        chev.setAttribute("aria-hidden", "true");
        // Flag icon (pole + pennant) — faces right when collapsed, flips to
        // face left when the step is open.
        chev.innerHTML =
          '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" ' +
          'stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
          'stroke-linejoin="round"><path d="M5 21V4"/>' +
          '<path d="M5 4h11l-2.5 3.5L16 11H5z" fill="currentColor" ' +
          'stroke="none"/></svg>';
        control.append(chev);

        head.append(numEl, titles, control);
        heading.appendChild(head);

        const body = document.createElement("div");
        body.className = "bf-step-body";
        body.id = panelId;
        body.setAttribute("role", "region");
        body.setAttribute("aria-labelledby", headId);
        const inner = document.createElement("div");
        inner.className = "bf-step-body-inner";
        body.appendChild(inner);

        inner.appendChild(content);
        wrapper.append(heading, body);
        stepsContainer.appendChild(wrapper);

        steps.push({ type, wrapper, head, numEl, summaryEl });
      });

      const isHidden = (s: Step) => s.wrapper.style.display === "none";
      const openStep = (idx: number) =>
        steps.forEach((s, i) => {
          const open = i === idx;
          s.wrapper.classList.toggle("is-open", open);
          s.head.setAttribute("aria-expanded", String(open));
        });
      const nextVisible = (from: number) => {
        for (let i = from + 1; i < steps.length; i++) {
          if (!isHidden(steps[i])) return i;
        }
        return -1;
      };

      const q = (sel: string) => root.querySelector<HTMLElement>(sel);
      const summarize = (s: Step): string => {
        switch (s.type) {
          case "model": {
            const el = Array.from(
              root.querySelectorAll<HTMLElement>(".model-option.selected"),
            ).find((e) => !e.classList.contains("material-option"));
            return el?.getAttribute("data-fc-name") ?? "";
          }
          case "material":
            return q(".material-option.selected")?.getAttribute("data-fc-name") ?? "";
          case "delivery":
            return q(".bf-dopt.selected")?.getAttribute("data-fc-name") ?? "";
          case "size":
            return q(".spec-option.selected")?.getAttribute("data-fc-name") ?? "";
          case "quantity": {
            const custom = q("#custom-quantity.selected");
            if (custom) {
              const v = custom
                .querySelector<HTMLInputElement>(".quantity-input")
                ?.value.trim();
              if (v) return `${v}×`;
            }
            const tier = q(
              ".spec-quantity-pricing-option.selected:not(#custom-quantity)",
            );
            const qty =
              tier?.getAttribute("data-fc-quantity") ||
              tier?.querySelector(".quantitycount")?.textContent?.trim();
            return qty ?? "";
          }
          case "configuration":
            return q(".config-options.selected")?.getAttribute("data-fc-name") ?? "";
          case "accessories": {
            let total = 0;
            for (const v of accessoryQtys.values()) total += v;
            // Fallback to the DOM count before any change event has fired
            // (e.g. a cart restored with accessories pre-selected).
            if (total === 0) {
              total = Array.from(
                root.querySelectorAll<HTMLElement>(".accessory-qty"),
              ).reduce(
                (sum, el) => sum + (parseInt(el.textContent ?? "0", 10) || 0),
                0,
              );
            }
            return total > 0 ? `${total} added` : "";
          }
          case "design": {
            const el = q(".design-option.selected");
            if (!el) return "";
            return (
              el.getAttribute("data-fc-name") ??
              el.querySelector(".text-block-15")?.textContent?.trim() ??
              ""
            );
          }
          default:
            return "";
        }
      };

      const refresh = () => {
        let visN = 0;
        // Every step is freely clickable — completeness is enforced only by
        // the QuoteWidget's "Next Step" gate, not by locking steps here.
        steps.forEach((s) => {
          const hidden = isHidden(s);
          if (!hidden) visN += 1;
          const sum = summarize(s);
          const complete = sum.length > 0;
          s.summaryEl.textContent = sum;
          s.wrapper.classList.toggle("is-complete", complete);
          s.numEl.textContent = complete ? "✓" : String(visN);
        });
      };

      const deliveryStep = steps.find((s) => s.type === "delivery");
      const syncDeliveryVisibility = () => {
        if (!deliveryStep) return;
        const hidden = deliverySection?.classList.contains("is-hidden") ?? true;
        deliveryStep.wrapper.style.display = hidden ? "none" : "";
      };

      steps.forEach((s, i) => {
        const handler = () => {
          const open = s.wrapper.classList.contains("is-open");
          openStep(open ? -1 : i);
        };
        s.head.addEventListener("click", handler);
        cleanups.push(() => s.head.removeEventListener("click", handler));
      });

      const onSelect = (e: Event) => {
        const target = e.target as HTMLElement;
        const opt = target.closest(
          "[data-fc-option], #custom-quantity, .accessory-step, .quantity-submit",
        );
        if (!opt) return;
        const stepWrapper = target.closest<HTMLElement>(".bf-step");
        // Defer so bindSingleSelect / material reveal handlers run first and
        // the .selected state we read here is up to date.
        queueMicrotask(() => {
          syncDeliveryVisibility();
          refresh();
          if (!stepWrapper) return;
          const idx = steps.findIndex((s) => s.wrapper === stepWrapper);
          if (idx < 0) return;
          if (
            SINGLE_SELECT.has(steps[idx].type) &&
            summarize(steps[idx]).length > 0
          ) {
            const n = nextVisible(idx);
            if (n >= 0) openStep(n);
          }
        });
      };
      root.addEventListener("click", onSelect);
      cleanups.push(() => root.removeEventListener("click", onSelect));

      // The Accessories step is multi-select and its tiles are React-owned
      // (AccessoryCard), so neither bindSingleSelect nor the onSelect click
      // path reliably reflects its quantity. Listen to the card's broadcast
      // instead and refresh the moment any accessory qty changes — so the step
      // lights up (✓) on the first piece added and dims again at zero.
      const onAccessoryChange = (e: Event) => {
        const detail = (e as CustomEvent<AccessoryChange>).detail;
        if (!detail) return;
        accessoryQtys.set(detail.id, detail.quantity);
        refresh();
      };
      window.addEventListener(ACCESSORY_EVENT, onAccessoryChange);
      cleanups.push(() =>
        window.removeEventListener(ACCESSORY_EVENT, onAccessoryChange),
      );

      syncDeliveryVisibility();
      refresh();
      const firstVisible = steps.findIndex((s) => !isHidden(s));
      openStep(firstVisible >= 0 ? firstVisible : 0);
    }

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <div ref={rootRef} data-flag-slug={slug} style={{ display: "contents" }}>
      {children}
    </div>
  );
}
