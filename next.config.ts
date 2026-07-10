import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the Turbopack workspace root to THIS project directory. Without it,
  // Next infers the root from the nearest lockfile, and an orphan
  // `C:\Users\Ken\package-lock.json` (82-byte stray, no package.json beside it)
  // makes it pick the home dir as root — a dev server resolving that root has
  // no `app/` directory and 404s EVERY route. See handoff troubleshooting.
  turbopack: {
    root: __dirname,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1440, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // 31 days — hero/product imagery is content-stable; long cache cuts
    // repeat optimizer work + bandwidth.
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.prod.website-files.com",
      },
    ],
  },
};

export default nextConfig;
