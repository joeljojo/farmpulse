// Serves the bundled service worker (/serwist/sw.js) and its source map (FP-6.1). See src/sw.ts.
import { spawnSync } from "node:child_process";
import { createSerwistRoute } from "@serwist/turbopack";

// The home page (static) and the offline page change with the code, so their precache revision is the commit (or a
// fresh id outside git). With the home page precached, "Continue with {area}" works offline from the first visit.
const revision = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout?.trim() || crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  additionalPrecacheEntries: [
    { url: "/", revision },
    { url: "/~offline", revision },
  ],
  swSrc: "src/sw.ts",
  // Precache the app shell and the icons; public/geo is read on the server only.
  globPatterns: [".next/static/**/*.{js,css,woff2,png,svg,ico}", "public/icons/*.png"],
  useNativeEsbuild: true,
});
