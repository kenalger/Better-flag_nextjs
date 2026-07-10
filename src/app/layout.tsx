import type { Metadata } from "next";
import Script from "next/script";
import WebflowInit from "@/components/WebflowInit";
import Cart from "@/components/Cart";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://betterflags.com",
  ),
  title: "Better Flags | Biodegradable Polyester Flags with CiCLO\u00AE",
  description:
    "The only planet-friendly polyester flag on earth. Shop custom and ready-to-buy biodegradable flags made with CiCLO\u00AE technology. Sustainable, durable, certified.",
  openGraph: {
    title: "Better Flags | Biodegradable Polyester Flags with CiCLO\u00AE",
    description:
      "The only planet-friendly polyester flag on earth. Shop custom and ready-to-buy biodegradable flags made with CiCLO\u00AE technology. Sustainable, durable, certified.",
    type: "website",
    images: ["/images/Better-Flags-Website-Thumbnail.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Better Flags | Biodegradable Polyester Flags with CiCLO\u00AE",
    description:
      "The only planet-friendly polyester flag on earth. Shop custom and ready-to-buy biodegradable flags made with CiCLO\u00AE technology. Sustainable, durable, certified.",
  },
  icons: {
    icon: "/images/favicon.png",
    apple: "/images/webclip.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link href="/css/normalize.css" rel="stylesheet" type="text/css" />
        <link href="/css/webflow.css" rel="stylesheet" type="text/css" />
        <link
          href="/css/better-flags.webflow.css"
          rel="stylesheet"
          type="text/css"
        />
        {/* Self-hosted Spacegrotesk (primary font) — preload the Regular face
            so first paint doesn't wait on the CSS-triggered @font-face fetch.
            See public/css/better-flags.webflow.css. */}
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          href="/fonts/SpaceGrotesk-Regular.woff2"
          crossOrigin="anonymous"
        />
        {/* Only Manrope + Montserrat are actually used from Google Fonts (Inter
            is unused). Loaded via a single non-blocking CSS2 <link> with
            display=swap instead of the render-blocking WebFont.load JS. */}
        <link
          href="https://fonts.gstatic.com"
          rel="preconnect"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700&family=Montserrat:wght@400;700&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css"
        />
      </head>
      <body>
        {children}
        <WebflowInit />
        <Cart />
        {/*
          Webflow's IX2 (Interactions) runtime drives the scroll-triggered
          fade/slide-up animations on every `data-w-id` element. Loading the
          actual `webflow.js` bundle lets those animations play exactly as
          they were authored in Webflow. Order matters: jQuery first, then
          webflow.js (which depends on it).
        */}
        <Script
          src="https://d3e54v103j8qbb.cloudfront.net/js/jquery-3.5.1.min.dc5e7f18c8.js?site=69071a748be5e6bc17b6eb12"
          strategy="afterInteractive"
        />
        <Script src="/js/webflow.js" strategy="afterInteractive" />
        <Script
          src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
