/// <reference lib="esnext" />
/// <reference lib="webworker" />
// The service worker (FP-6.1), bundled by @serwist/turbopack through src/app/serwist/[path]/route.ts.
// - The app shell (Next's static JS/CSS, public/icons, the home page and /~offline) is precached.
// - Pages are network-first: a fresh copy is saved on every visit (and every in-app navigation, see SerwistProvider),
//   so the last viewed area stays readable offline for a week. <OfflineNotice> shows when that copy was saved.
// - A page never visited falls back to /~offline. API calls (Ask, feedback) are never cached here.
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, RouteMatchCallbackOptions, SerwistGlobalConfig } from "serwist";
import { ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const WEEK_S = 7 * 24 * 60 * 60;
/** Area pages: /{tab}/{county}/{sub-county}. Keep in step with AREA_TABS in src/lib/places/href.ts. */
const AREA_PAGE = /^\/(advice|forecast|season|map|crops|market|ask)\/[a-z0-9-]+\/[a-z0-9-]+\/?$/;

/** A full page (HTML) request: a navigation, or a page URL the window asked us to save (no RSC header). */
function isPage({ request, url, sameOrigin }: RouteMatchCallbackOptions) {
  return (
    sameOrigin &&
    request.method === "GET" &&
    request.headers.get("RSC") !== "1" &&
    !url.pathname.startsWith("/api/") &&
    !url.pathname.startsWith("/_next/") &&
    (request.mode === "navigate" || request.destination === "document" || request.destination === "")
  );
}

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Never cache the API: answers and limits must come from the server.
    { matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/"), handler: new NetworkOnly() },
    {
      matcher: (opts) => isPage(opts) && AREA_PAGE.test(opts.url.pathname),
      handler: new NetworkFirst({
        cacheName: "fp-area-pages",
        networkTimeoutSeconds: 10,
        plugins: [new ExpirationPlugin({ maxEntries: 24, maxAgeSeconds: WEEK_S })],
      }),
    },
    {
      matcher: (opts) => isPage(opts) && !/\.\w+$/.test(opts.url.pathname),
      handler: new NetworkFirst({
        cacheName: "fp-pages",
        networkTimeoutSeconds: 10,
        plugins: [new ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: WEEK_S })],
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [{ url: "/~offline", matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();
