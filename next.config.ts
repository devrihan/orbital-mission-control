import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The floating dev badge sits on top of the phone tab bar; errors still show.
  devIndicators: false,
  turbopack: {
    root: import.meta.dirname,
    // satellite.js ships multi-threaded WASM that spawns itself as a worker, which
    // hangs Turbopack production builds. The app only uses the plain JS propagator.
    resolveAlias: {
      "#wasm-single-thread": "./src/lib/wasm-stub.ts",
      "#wasm-multi-thread": "./src/lib/wasm-stub.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
