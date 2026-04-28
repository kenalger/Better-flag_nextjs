import type { Metadata } from "next";
import Script from "next/script";
import WebflowInit from "@/components/WebflowInit";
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
        <link href="https://fonts.googleapis.com" rel="preconnect" />
        <link
          href="https://fonts.gstatic.com"
          rel="preconnect"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css"
        />
        <Script
          src="https://ajax.googleapis.com/ajax/libs/webfont/1.6.26/webfont.js"
          strategy="beforeInteractive"
        />
        <Script id="webfont-loader" strategy="beforeInteractive">
          {`WebFont.load({google:{families:["Montserrat:100,100italic,200,200italic,300,300italic,400,400italic,500,500italic,600,600italic,700,700italic,800,800italic,900,900italic","Inter:300,400,500,600,700","Manrope:300,400,500,600,700"]}});`}
        </Script>
      </head>
      <body>
        {children}
        <WebflowInit />
        <Script
          src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
