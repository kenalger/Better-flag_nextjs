"use client";

import { useEffect } from "react";

export default function WebflowInit() {
  useEffect(() => {
    // 1. Reveal animations are now driven by Webflow's own IX2 runtime
    //    (`webflow.js` loaded in layout.tsx). It reads each element's
    //    `data-w-id`, looks up the matching animation definition embedded
    //    in the bundle, and plays it on the right trigger (load, scroll-in
    //    view, hover, …). Nothing for us to do here.

    // 2. FAQ dropdown toggle (event-delegated so it works on FAQs added by
    //    every route, not just the ones present at app mount)
    const setIcons = (root: HTMLElement, open: boolean) => {
      const plus = root.querySelector<HTMLElement>(".faq_plus");
      const minus = root.querySelector<HTMLElement>(".faq_minus");
      if (plus) plus.style.opacity = open ? "0" : "1";
      if (minus) minus.style.opacity = open ? "1" : "0";
    };

    // Animate the contents panel between 0 and its natural height. CSS can't
    // transition to/from `height: auto`, so we drive explicit pixel heights and
    // only settle on `auto` once the open animation has finished (keeps the
    // panel responsive to content/viewport changes afterwards).
    const openContents = (content: HTMLElement) => {
      content.style.height = content.scrollHeight + "px";
      const onEnd = (e: TransitionEvent) => {
        if (e.propertyName !== "height") return;
        if (content.classList.contains("w--open")) content.style.height = "auto";
        content.removeEventListener("transitionend", onEnd);
      };
      content.addEventListener("transitionend", onEnd);
    };

    const closeContents = (content: HTMLElement) => {
      // If currently `auto`, pin to a concrete px height and force a reflow so
      // the browser has a start value to animate from before we go to 0.
      content.style.height = content.scrollHeight + "px";
      void content.offsetHeight; // reflow
      content.style.height = "0px";
    };

    const onFaqClick = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const toggle = target?.closest<HTMLElement>(".faq_toggle");
      if (!toggle) return;
      const faq = toggle.closest<HTMLElement>(".faq");
      if (!faq) return;
      const isOpen = faq.classList.contains("faq--open");

      document.querySelectorAll<HTMLElement>(".faq.faq--open").forEach((openFaq) => {
        if (openFaq === faq) return;
        openFaq.classList.remove("faq--open");
        const content = openFaq.querySelector<HTMLElement>(".faq_contents");
        if (content) {
          content.classList.remove("w--open");
          closeContents(content);
        }
        setIcons(openFaq, false);
      });

      faq.classList.toggle("faq--open", !isOpen);
      const content = faq.querySelector<HTMLElement>(".faq_contents");
      if (content) {
        content.classList.toggle("w--open", !isOpen);
        if (isOpen) closeContents(content);
        else openContents(content);
      }
      setIcons(faq, !isOpen);
    };
    // FAQ toggle never calls preventDefault → mark passive so the browser can
    // dispatch the click without waiting on this handler.
    document.addEventListener("click", onFaqClick, { passive: true });

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // 3. Button hover effects — passive: these listeners only set a style, they
    //    never preventDefault.
    document.querySelectorAll(".button").forEach((btn) => {
      const overlay = btn.querySelector(".btn_overlay") as HTMLElement;
      if (!overlay) return;
      btn.addEventListener(
        "mouseenter",
        () => { overlay.style.transform = "translateY(0%)"; },
        { passive: true },
      );
      btn.addEventListener(
        "mouseleave",
        () => { overlay.style.transform = "translateY(100%)"; },
        { passive: true },
      );
    });

    // 4. Counter animation — skipped entirely under reduced motion (the final
    //    value is set immediately instead of counting up).
    const counterObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            const target = parseInt(el.textContent || "0", 10);
            if (isNaN(target)) return;
            if (reduceMotion) {
              el.textContent = target.toString();
              counterObserver.unobserve(el);
              return;
            }
            let current = 0;
            const step = target / (1000 / 16);
            const animate = () => {
              current += step;
              if (current >= target) {
                el.textContent = target.toString();
              } else {
                el.textContent = Math.floor(current).toString();
                requestAnimationFrame(animate);
              }
            };
            animate();
            counterObserver.unobserve(el);
          }
        });
      },
      { threshold: 0.5 }
    );
    document.querySelectorAll(".counter").forEach((el) => counterObserver.observe(el));

    // 5. Scroll indicator rotation
    const scrollText = document.querySelector(".scroll_text") as HTMLElement;
    if (scrollText) {
      // CSS animation handles the spin, no JS needed
    }

    return () => {
      counterObserver.disconnect();
      document.removeEventListener("click", onFaqClick);
    };
  }, []);

  return null;
}
