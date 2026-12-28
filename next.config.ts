import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // the badge would cover the plan in the bottom bar; build and runtime errors still open on their own
  devIndicators: false,
  experimental: {
    // The dev cache on disk kept serving old CSS after a git pull, which broke the layout.
    turbopackFileSystemCacheForDev: false,
  },
  // the start page, and addresses of pages that became part of another one
  redirects: async () =>
    [
      ["/", "/overview"],
      ["/plan", "/veto"],
      ["/unusual", "/teams"],
      ["/opponent", "/teams"],
      ["/players", "/overview"],
      ["/patterns", "/signs"],
      ["/tells", "/signs"],
      ["/tree", "/mid-round"],
      ["/explorer", "/mid-round"],
    ].map(([source, destination]) => ({ source, destination, permanent: false })),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
