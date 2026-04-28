"use client";

import { useEffect } from "react";

export default function WebflowInit() {
  useEffect(() => {
    // 1. Immediately remove opacity:0 from all animated elements
    // (Webflow sets these for its animation engine which we don't have).
    // Match only exact "0" — substrings like "0.24" must be left alone so
    // intentional dimming on hover lists keeps working.
    document.querySelectorAll<HTMLElement>(
      '[style*="opacity:0"], [style*="opacity: 0"]',
    ).forEach((htmlEl) => {
      if (htmlEl.classList.contains("nav_overlay") ||
          htmlEl.classList.contains("burger_icon") ||
          htmlEl.classList.contains("burger_close")) return;
      const current = htmlEl.style.opacity;
      if (current !== "0" && current !== "") return;
      htmlEl.style.opacity = "1";
    });

    // Also fix any transform that was set for animation start states
    document.querySelectorAll('[style*="translate3d(0, 100%"]').forEach((el) => {
      const htmlEl = el as HTMLElement;
      if (htmlEl.classList.contains("btn_overlay") ||
          htmlEl.classList.contains("nav_overlay")) return;
      htmlEl.style.transform = "none";
    });

    document.querySelectorAll('[style*="scale3d(0.4"]').forEach((el) => {
      (el as HTMLElement).style.transform = "none";
    });

    document.querySelectorAll('[style*="scale3d(0, 0"]').forEach((el) => {
      (el as HTMLElement).style.transform = "none";
      (el as HTMLElement).style.opacity = "1";
    });

    // 2. FAQ dropdown toggle (event-delegated so it works on FAQs added by
    //    every route, not just the ones present at app mount)
    const onFaqClick = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const toggle = target?.closest<HTMLElement>(".faq_toggle");
      if (!toggle) return;
      const faq = toggle.closest<HTMLElement>(".faq");
      if (!faq) return;
      const isOpen = faq.classList.contains("faq--open");

      const setIcons = (root: HTMLElement, open: boolean) => {
        const plus = root.querySelector<HTMLElement>(".faq_plus");
        const minus = root.querySelector<HTMLElement>(".faq_minus");
        if (plus) plus.style.opacity = open ? "0" : "1";
        if (minus) minus.style.opacity = open ? "1" : "0";
      };

      document.querySelectorAll<HTMLElement>(".faq.faq--open").forEach((openFaq) => {
        if (openFaq === faq) return;
        openFaq.classList.remove("faq--open");
        const content = openFaq.querySelector<HTMLElement>(".faq_contents");
        if (content) {
          content.classList.remove("w--open");
          content.style.height = "0px";
        }
        setIcons(openFaq, false);
      });

      faq.classList.toggle("faq--open", !isOpen);
      const content = faq.querySelector<HTMLElement>(".faq_contents");
      if (content) {
        content.classList.toggle("w--open", !isOpen);
        content.style.height = isOpen ? "0px" : "auto";
      }
      setIcons(faq, !isOpen);
    };
    document.addEventListener("click", onFaqClick);

    // 3. Button hover effects
    document.querySelectorAll(".button").forEach((btn) => {
      const overlay = btn.querySelector(".btn_overlay") as HTMLElement;
      if (!overlay) return;
      btn.addEventListener("mouseenter", () => { overlay.style.transform = "translateY(0%)"; });
      btn.addEventListener("mouseleave", () => { overlay.style.transform = "translateY(100%)"; });
    });

    // 4. Counter animation
    const counterObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            const target = parseInt(el.textContent || "0", 10);
            if (isNaN(target)) return;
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
