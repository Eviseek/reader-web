import os from "node:os";
import type { NextConfig } from "next";

/**
 * This Mac's names on the local network: its Bonjour name (e.g. `Evas-MacBook-Pro.local`) and
 * its IPv4 addresses. `pnpm dev:https` serves the app to a phone on the same Wi-Fi under these
 * names, and Next's dev server blocks dev assets for any hostname not listed in
 * `allowedDevOrigins`. Read at startup, so a new Wi-Fi IP only needs a dev server restart.
 */
function lanHostnames(): string[] {
  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
  return [os.hostname(), ...addresses];
}

const nextConfig: NextConfig = {
  // Hide the idle dev badge (it showed up in e2e screenshots); errors still surface.
  devIndicators: false,
  // Dev only (ignored by `next build`): lets a phone on the same Wi-Fi load the dev server.
  allowedDevOrigins: lanHostnames(),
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
