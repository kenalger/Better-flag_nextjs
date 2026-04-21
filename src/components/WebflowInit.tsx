"use client";

import { useEffect } from "react";

export default function WebflowInit() {
  useEffect(() => {
    // 1. Immediately remove opacity:0 from all animated elements
    // (Webflow sets these for its animation engine which we don't have)
    document.querySelectorAll('[style*="opacity:0"], [style*="opacity: 0"]').forEach((el) => {
      const htmlEl = el as HTMLElement;
      // Don't touch nav overlay or burger icons
      if (htmlEl.classList.contains("nav_overlay") ||
          htmlEl.classList.contains("burger_icon") ||
          htmlEl.classList.contains("burger_close")) return;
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

    // 2. FAQ dropdown toggle
    document.querySelectorAll(".faq_toggle").forEach((toggle) => {
      toggle.addEventListener("click", function (this: HTMLElement) {
        const faq = this.closest(".faq") as HTMLElement | null;
        if (!faq) return;
        const isOpen = faq.classList.contains("faq--open");

        // Close all other FAQs
        document.querySelectorAll(".faq.faq--open").forEach((openFaq) => {
          if (openFaq !== faq) {
            openFaq.classList.remove("faq--open");
            const content = openFaq.querySelector(".faq_contents") as HTMLElement;
            if (content) content.style.height = "0px";
            const plus = openFaq.querySelector(".faq_plus") as HTMLElement;
            const minus = openFaq.querySelector(".faq_minus") as HTMLElement;
            if (plus) plus.style.opacity = "1";
            if (minus) minus.style.opacity = "0";
          }
        });

        if (isOpen) {
          faq.classList.remove("faq--open");
          const content = faq.querySelector(".faq_contents") as HTMLElement;
          if (content) content.style.height = "0px";
          const plus = faq.querySelector(".faq_plus") as HTMLElement;
          const minus = faq.querySelector(".faq_minus") as HTMLElement;
          if (plus) plus.style.opacity = "1";
          if (minus) minus.style.opacity = "0";
        } else {
          faq.classList.add("faq--open");
          const content = faq.querySelector(".faq_contents") as HTMLElement;
          if (content) content.style.height = "auto";
          const plus = faq.querySelector(".faq_plus") as HTMLElement;
          const minus = faq.querySelector(".faq_minus") as HTMLElement;
          if (plus) plus.style.opacity = "0";
          if (minus) minus.style.opacity = "1";
        }
      });
    });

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
    };
  }, []);

  return null;
}
