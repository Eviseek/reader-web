import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the idle dev badge (it showed up in e2e screenshots); errors still surface.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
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
