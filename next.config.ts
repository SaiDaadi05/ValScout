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
  // addresses from before the pages were grouped into Scout, Read, Follow and Answer
  redirects: async () =>
    [
      ["/", "/overview"],
      ["/plan", "/veto"],
      ["/unusual", "/opponent"],
      ["/patterns", "/tells"],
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
