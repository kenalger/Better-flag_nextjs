"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Fired whenever the full-screen nav menu opens or closes (`detail.open`).
 * Lets fixed-position UI like the configurator's floating quote bar slide
 * out of the way so it doesn't sit on top of the menu overlay.
 */
export const NAV_STATE_EVENT = "bf-nav-state";

export default function Navigation() {
  const pathname = usePathname();
  // Routes that start the navbar transparent and fade to solid on scroll —
  // currently the landing page and any individual resource article (which
  // sits under a full-bleed hero image).
  const transparentAtTop =
    pathname === "/" ||
    /^\/resources\/[^/]+$/.test(pathname ?? "");
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!transparentAtTop) return;
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [transparentAtTop]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  // Broadcast open/close so the configurator's floating quote bar can move
  // out of the way of the full-screen menu overlay.
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(NAV_STATE_EVENT, { detail: { open: menuOpen } }),
    );
  }, [menuOpen]);

  const solidNav = !transparentAtTop || scrolled || menuOpen;

  return (
    <div
      role="banner"
      className="navigation"
      style={{
        backgroundColor: solidNav ? "#1a1a1a" : "transparent",
        transition: "background-color 0.3s ease",
      }}
    >
      {/* Overlay - covers the left side when menu is open */}
      <div
        className="nav_overlay"
        style={{
          opacity: menuOpen ? 1 : 0,
          pointerEvents: menuOpen ? "auto" : "none",
          transition: "opacity 0.4s ease",
        }}
        onClick={() => setMenuOpen(false)}
      />
      <div
        className="navigation_container"
        style={{ minHeight: 88, alignItems: "center" }}
      >
        <Link href="/" className="brand_link w--current" style={{ zIndex: 5 }}>
          <img src="/images/BF-CiCLO-Logo.svg" loading="lazy" alt="Better Flags | CiClO Flags" />
        </Link>

        {/* Nav menu - overriding webflow.css display:none with inline style */}
        <nav
          role="navigation"
          className="nav_menus"
          aria-hidden={!menuOpen}
          style={{
            display: "flex",
            transform: menuOpen ? "translateY(0)" : "translateY(-100%)",
            transition: "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)",
            pointerEvents: menuOpen ? "auto" : "none",
          }}
        >
          <div className="navigation_menu-container">
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 10,
              }}
            >
              {["Our Story", "Ready-to-Buy", "Custom Flags", "Sustainability", "Resources", "Contact"].map((label) => {
                const href = label === "Our Story" ? "/about" : label === "Contact" ? "/contact-us" : `/${label.toLowerCase().replace(/\s+/g, "-")}`;
                // Active when the current path matches the link or sits under it
                // (e.g. /resources/some-article should keep "Resources" highlighted).
                const isActive = pathname === href || (pathname?.startsWith(href + "/") ?? false);
                return (
                  <Link
                    key={label}
                    href={href}
                    className="nav_link"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    style={{
                      display: "block",
                      lineHeight: 1.1,
                      transformOrigin: "left center",
                      color: isActive ? "#2D7FF9" : undefined,
                      transform: isActive ? "scale(1.08)" : undefined,
                    }}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
            <div className="nav_socials-container">
              <div className="nav_contacts">
                <a href="mailto:Niek@betterflags.eu" className="nav_contact-link w-inline-block">
                  <div className="embed_icon w-embed">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4 20C3.45 20 2.97933 19.8043 2.588 19.413C2.19667 19.0217 2.00067 18.5507 2 18V6C2 5.45 2.196 4.97933 2.588 4.588C2.98 4.19667 3.45067 4.00067 4 4H20C20.55 4 21.021 4.196 21.413 4.588C21.805 4.98 22.0007 5.45067 22 6V18C22 18.55 21.8043 19.021 21.413 19.413C21.0217 19.805 20.5507 20.0007 20 20H4ZM12 13L20 8V6L12 11L4 6V8L12 13Z" fill="#FFC831" /></svg>
                  </div>
                  <div className="text-block is-nav">Niek@betterflags.eu</div>
                </a>
                <a href="tel:+31852033509" className="nav_contact-link w-inline-block">
                  <div className="embed_icon w-embed">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M19.95 21C17.8667 21 15.8083 20.546 13.775 19.638C11.7417 18.73 9.89167 17.4423 8.225 15.775C6.55833 14.1077 5.271 12.2577 4.363 10.225C3.455 8.19233 3.00067 6.134 3 4.05C3 3.75 3.1 3.5 3.3 3.3C3.5 3.1 3.75 3 4.05 3H8.1C8.33333 3 8.54167 3.07933 8.725 3.238C8.90833 3.39667 9.01667 3.584 9.05 3.8L9.7 7.3C9.73333 7.56667 9.725 7.79167 9.675 7.975C9.625 8.15833 9.53333 8.31667 9.4 8.45L6.975 10.9C7.30833 11.5167 7.704 12.1123 8.162 12.687C8.62 13.2617 9.12433 13.816 9.675 14.35C10.1917 14.8667 10.7333 15.346 11.3 15.788C11.8667 16.23 12.4667 16.634 13.1 17L15.45 14.65C15.6 14.5 15.796 14.3877 16.038 14.313C16.28 14.2383 16.5173 14.2173 16.75 14.25L20.2 14.95C20.4333 15.0167 20.625 15.1377 20.775 15.313C20.925 15.4883 21 15.684 21 15.9V19.95C21 20.25 20.9 20.5 20.7 20.7C20.5 20.9 20.25 21 19.95 21Z" fill="#FFC831" /></svg>
                  </div>
                  <div className="text-block is-nav">+31 85 2033509</div>
                </a>
                <a href="#" className="nav_contact-link w-inline-block">
                  <div className="embed_icon w-embed">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 11.5C11.337 11.5 10.7011 11.2366 10.2322 10.7678C9.76339 10.2989 9.5 9.66304 9.5 9C9.5 8.33696 9.76339 7.70107 10.2322 7.23223C10.7011 6.76339 11.337 6.5 12 6.5C12.663 6.5 13.2989 6.76339 13.7678 7.23223C14.2366 7.70107 14.5 8.33696 14.5 9C14.5 9.3283 14.4353 9.65339 14.3097 9.95671C14.1841 10.26 13.9999 10.5356 13.7678 10.7678C13.5356 10.9999 13.26 11.1841 12.9567 11.3097C12.6534 11.4353 12.3283 11.5 12 11.5ZM12 2C10.1435 2 8.36301 2.7375 7.05025 4.05025C5.7375 5.36301 5 7.14348 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 7.14348 18.2625 5.36301 16.9497 4.05025C15.637 2.7375 13.8565 2 12 2Z" fill="#FFC831" /></svg>
                  </div>
                  <div className="text-block is-nav">Ronde Tocht 11, Amsterdam, Netherlands 1507 CC</div>
                </a>
              </div>
              <div className="nav_social-links">
                <a href="#" className="nav_social-link w-inline-block"><div className="embed_icon w-embed"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M22 12.3038C22 6.74719 17.5229 2.24268 12 2.24268C6.47715 2.24268 2 6.74719 2 12.3038C2 17.3255 5.65684 21.4879 10.4375 22.2427V15.2121H7.89844V12.3038H10.4375V10.0872C10.4375 7.56564 11.9305 6.1728 14.2146 6.1728C15.3088 6.1728 16.4531 6.36931 16.4531 6.36931V8.84529H15.1922C13.95 8.84529 13.5625 9.6209 13.5625 10.4166V12.3038H16.3359L15.8926 15.2121H13.5625V22.2427C18.3432 21.4879 22 17.3257 22 12.3038Z" fill="#1A1A1A"/></svg></div></a>
                <a href="#" className="nav_social-link w-inline-block"><div className="embed_icon w-embed"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path fillRule="evenodd" clipRule="evenodd" d="M16 3.24268H8C5.23858 3.24268 3 5.48126 3 8.24268V16.2427C3 19.0041 5.23858 21.2427 8 21.2427H16C18.7614 21.2427 21 19.0041 21 16.2427V8.24268C21 5.48126 18.7614 3.24268 16 3.24268ZM19.25 16.2427C19.2445 18.0353 17.7926 19.4872 16 19.4927H8C6.20735 19.4872 4.75549 18.0353 4.75 16.2427V8.24268C4.75549 6.45003 6.20735 4.99817 8 4.99268H16C17.7926 4.99817 19.2445 6.45003 19.25 8.24268V16.2427ZM16.75 8.49268C17.3023 8.49268 17.75 8.04496 17.75 7.49268C17.75 6.9404 17.3023 6.49268 16.75 6.49268C16.1977 6.49268 15.75 6.9404 15.75 7.49268C15.75 8.04496 16.1977 8.49268 16.75 8.49268ZM12 7.74268C9.51472 7.74268 7.5 9.7574 7.5 12.2427C7.5 14.728 9.51472 16.7427 12 16.7427C14.4853 16.7427 16.5 14.728 16.5 12.2427C16.5027 11.0484 16.0294 9.90225 15.1849 9.05776C14.3404 8.21327 13.1943 7.74002 12 7.74268ZM9.25 12.2427C9.25 13.7615 10.4812 14.9927 12 14.9927C13.5188 14.9927 14.75 13.7615 14.75 12.2427C14.75 10.7239 13.5188 9.49268 12 9.49268C10.4812 9.49268 9.25 10.7239 9.25 12.2427Z" fill="#1A1A1A"/></svg></div></a>
                <a href="#" className="nav_social-link w-inline-block"><div className="embed_icon w-embed"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path fillRule="evenodd" clipRule="evenodd" d="M4.5 3.24268C3.67157 3.24268 3 3.91425 3 4.74268V19.7427C3 20.5711 3.67157 21.2427 4.5 21.2427H19.5C20.3284 21.2427 21 20.5711 21 19.7427V4.74268C21 3.91425 20.3284 3.24268 19.5 3.24268H4.5ZM8.52076 7.2454C8.52639 8.20165 7.81061 8.79087 6.96123 8.78665C6.16107 8.78243 5.46357 8.1454 5.46779 7.24681C5.47201 6.40165 6.13998 5.72243 7.00764 5.74212C7.88795 5.76181 8.52639 6.40728 8.52076 7.2454ZM12.2797 10.0044H9.75971H9.7583V18.5643H12.4217V18.3646C12.4217 17.9847 12.4214 17.6047 12.4211 17.2246C12.4203 16.2108 12.4194 15.1959 12.4246 14.1824C12.426 13.9363 12.4372 13.6804 12.5005 13.4455C12.7381 12.568 13.5271 12.0013 14.4074 12.1406C14.9727 12.2291 15.3467 12.5568 15.5042 13.0898C15.6013 13.423 15.6449 13.7816 15.6491 14.129C15.6605 15.1766 15.6589 16.2242 15.6573 17.2719C15.6567 17.6417 15.6561 18.0117 15.6561 18.3815V18.5629H18.328V18.3576C18.328 17.9056 18.3278 17.4537 18.3275 17.0018C18.327 15.8723 18.3264 14.7428 18.3294 13.6129C18.3308 13.1024 18.276 12.599 18.1508 12.1054C17.9638 11.3713 17.5771 10.7638 16.9485 10.3251C16.5027 10.0129 16.0133 9.81178 15.4663 9.78928C15.404 9.78669 15.3412 9.7833 15.2781 9.77989C14.9984 9.76477 14.7141 9.74941 14.4467 9.80334C13.6817 9.95662 13.0096 10.3068 12.5019 10.9241C12.4429 10.9949 12.3852 11.0668 12.2991 11.1741L12.2797 11.1984V10.0044ZM5.68164 18.5671H8.33242V10.01H5.68164V18.5671Z" fill="#1A1A1A"/></svg></div></a>
                <a href="#" className="nav_social-link w-inline-block"><div className="embed_icon w-embed"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M21.5931 7.20301C21.4792 6.78041 21.2566 6.39501 20.9475 6.08518C20.6383 5.77534 20.2534 5.55187 19.8311 5.43701C18.2651 5.00701 12.0001 5.00001 12.0001 5.00001C12.0001 5.00001 5.73609 4.99301 4.16909 5.40401C3.74701 5.52415 3.36291 5.75078 3.05365 6.06214C2.7444 6.3735 2.52037 6.75913 2.40309 7.18201C1.99009 8.74801 1.98609 11.996 1.98609 11.996C1.98609 11.996 1.98209 15.26 2.39209 16.81C2.62209 17.667 3.29709 18.344 4.15509 18.575C5.73709 19.005 11.9851 19.012 11.9851 19.012C11.9851 19.012 18.2501 19.019 19.8161 18.609C20.2386 18.4943 20.6238 18.2714 20.9337 17.9622C21.2436 17.653 21.4675 17.2682 21.5831 16.846C21.9971 15.281 22.0001 12.034 22.0001 12.034C22.0001 12.034 22.0201 8.76901 21.5931 7.20301ZM9.99609 15.005L10.0011 9.00501L15.2081 12.01L9.99609 15.005Z" fill="#1A1A1A"/></svg></div></a>
              </div>
            </div>
          </div>
        </nav>

        {/* Burger button — class `w-nav-button` removed so Webflow's nav
            widget (loaded by webflow.js) doesn't grab and hide it. We
            drive open/close via React state ourselves. */}
        <div
          className="burger"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="menu"
          role="button"
          tabIndex={0}
          style={{ display: "flex", cursor: "pointer", alignSelf: "stretch" }}
        >
          <div className="burger_nav-wrapper">
            <div className="burger_icon w-embed" style={{ opacity: menuOpen ? 0 : 1, transition: "opacity 0.3s" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
                <path d="M3.75 5H26.25V7.5H3.75V5ZM3.75 13.75H26.25V16.25H3.75V13.75ZM3.75 22.5H26.25V25H3.75V22.5Z" fill="white" />
              </svg>
            </div>
            <div className="burger_close w-embed" style={{ opacity: menuOpen ? 1 : 0, transition: "opacity 0.3s" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none">
                <path d="M8.53317 25.6506L6.6665 23.7839L14.1332 16.3172L6.6665 8.85055L8.53317 6.98389L15.9998 14.4506L23.4665 6.98389L25.3332 8.85055L17.8665 16.3172L25.3332 23.7839L23.4665 25.6506L15.9998 18.1839L8.53317 25.6506Z" fill="white" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className="nav_line" />
    </div>
  );
}
