"use client";

import { useEffect, useRef } from "react";

/**
 * Client island that wires up the configurator interactions:
 * - single-select highlight on .model-option / .spec-option /
 *   .spec-quantity-pricing-option / .config-options
 * - single-toggle on .design-option
 * - multi-select on .accessories-option
 * - image gallery: clicking a .more-image swaps the .image-container background
 *   and shows prev/next arrows when more than one thumb exists
 *
 * Mirrors the inline scripts on https://betterflags.eu/custom-flags/<slug>.
 */
export default function Configurator({
  children,
}: {
  children: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const cleanups: Array<() => void> = [];

    function bindSingleSelect(selector: string) {
      const nodes = root!.querySelectorAll<HTMLElement>(selector);
      nodes.forEach((option) => {
        const handler = () => {
          const parent =
            option.parentElement ??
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

    function bindMultiSelect(selector: string) {
      const nodes = root!.querySelectorAll<HTMLElement>(selector);
      nodes.forEach((option) => {
        const handler = () => option.classList.toggle("selected");
        option.addEventListener("click", handler);
        cleanups.push(() => option.removeEventListener("click", handler));
      });
    }

    bindSingleSelect(".model-option");
    bindSingleSelect(".spec-option");
    bindSingleSelect(".spec-quantity-pricing-option");
    bindSingleSelect(".config-options");
    bindSingleSelect(".bf-dopt");
    bindSingleToggle(".design-option");
    bindMultiSelect(".accessories-option");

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

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <div ref={rootRef} style={{ display: "contents" }}>
      {children}
    </div>
  );
}
