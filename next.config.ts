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
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.prod.website-files.com",
      },
    ],
  },
};

export default nextConfig;
