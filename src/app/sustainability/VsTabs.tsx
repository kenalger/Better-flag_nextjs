"use client";

import { useEffect, useRef } from "react";

/**
 * Client island that turns the static `.vs_tabs` markup into an interactive
 * tabbed comparison. Mirrors Webflow's `.w-tabs` runtime: clicking a
 * `.vs_tab-link` switches `.w--current` on the link and `.w--tab-active` on
 * the matching `.vs_tab-pane` (matched via the `data-w-tab` attribute).
 */
export default function VsTabs({ children }: { children: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const links = Array.from(
      root.querySelectorAll<HTMLAnchorElement>(".vs_tab-link"),
    );
    const panes = Array.from(
      root.querySelectorAll<HTMLDivElement>(".vs_tab-pane"),
    );

    const cleanups: Array<() => void> = [];

    const activate = (tabId: string) => {
      links.forEach((link) =>
        link.classList.toggle(
          "w--current",
          link.getAttribute("data-w-tab") === tabId,
        ),
      );
      panes.forEach((pane) =>
        pane.classList.toggle(
          "w--tab-active",
          pane.getAttribute("data-w-tab") === tabId,
        ),
      );
      root.setAttribute("data-current", tabId);
    };

    links.forEach((link) => {
      const id = link.getAttribute("data-w-tab");
      if (!id) return;
      const handler = (e: Event) => {
        e.preventDefault();
        activate(id);
      };
      link.addEventListener("click", handler);
      cleanups.push(() => link.removeEventListener("click", handler));
    });

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <div ref={rootRef} style={{ display: "contents" }}>
      {children}
    </div>
  );
}
