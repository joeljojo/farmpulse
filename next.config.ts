import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // src/lib/advice/boundaries.ts reads the boundary files with fs; public/ is not in server functions by default.
  outputFileTracingIncludes: {
    "/**": ["./public/geo/*.json", "./public/geo/*.geojson"],
  },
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

// The service worker is built by the route in src/app/serwist/[path] (FP-6.1).
export default withSerwist(nextConfig);
