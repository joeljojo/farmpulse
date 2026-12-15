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

export default nextConfig;
