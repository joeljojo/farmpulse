# 0012 — Installable app and offline reading

Status: **Accepted** (agent, 2026-12-16). Phase 6, FP-6.1. Also covers FP-6.2.

## 1. Serwist through its Turbopack integration

The spec names Serwist. The app builds with Turbopack (Next.js 16), and `@serwist/next` needs webpack. So the service
worker comes from **`@serwist/turbopack` 9.6** (dev dependencies: `@serwist/turbopack`, `serwist`, `esbuild`). None
needs an account.

- `src/sw.ts` is the worker. The route `src/app/serwist/[path]/route.ts` bundles it with esbuild and serves
  `/serwist/sw.js` as a static file. `next.config.ts` is wrapped in `withSerwist`.
- `<SerwistProvider>` in the root layout registers the worker **in production builds only**. Dev and the dev-server e2e
  runs stay uncached, so a stale copy can't hide a code change. It does not reload the page when the connection
  returns. Someone might be typing a question.

## 2. What works offline

- **Precached** (on install): Next's static JS, CSS and fonts, `public/icons`, the **home page** (it is static) and
  **`/~offline`**. The home page and `/~offline` use the commit hash as their revision. `public/geo` is left out: only
  the server reads it.
- **Pages are network-first and saved for 7 days.** Area pages (`/{tab}/{county}/{sub-county}`) keep up to 24 copies;
  other pages keep up to 16. Pages are saved on a full load and on every in-app navigation: the provider asks the
  worker to fetch the page. When the network gives no answer within 10 s, the saved copy is shown. Serwist's defaults
  keep pages for 24 h, which is too short for "readable offline".
- The saved HTML holds the whole page, streamed parts included. So the advice, forecast tables and captions all show
  offline (the content appears about 0.5 s after the frame).
- **The API is never cached** (`NetworkOnly`). Ask answers and the daily limits always come from the server. Offline,
  Ask and place search fail with their usual error messages.
- A page that was never opened falls back to **`/~offline`**. It says so and offers "Continue with {last area}" from
  localStorage.
- **"Saved at" time (UAT-FP-16).** When the browser is offline, a bar above the header says when the page on screen
  was saved. The time comes from the `Date` header of the saved copy, shown in Kenya time. If there is no saved copy
  (for example the precached home page), the bar just says the visitor is offline.

The extra page fetch on in-app navigation adds one server render per page viewed. Weather and the other data come from
the Firestore cache, so this stays well inside the free tiers.

## 3. "Lighthouse PWA installable"

Lighthouse 12 removed the PWA category, so there is no Lighthouse score to check. `e2e/pwa.spec.ts` instead asks
Chrome itself: `Page.getInstallabilityErrors` over CDP must return no errors. It also checks the manifest and icons,
and runs the offline journey (reopen the area, the forecast and "Continue with", the fallback page, axe). The offline
tests need a production build (`npm run start`, or `E2E_BASE_URL`). Against the dev server they are skipped.

Icons: `scripts/pwa/build-icons.mjs` (`npm run pwa:icons`) draws the header's leaf on Harvest Amber. It makes 192 and
512 px icons, a maskable 512 px icon (leaf inside the safe zone) and a 180 px Apple touch icon.

## 4. FP-6.2 Kiswahili review: dropped

ADR 0002 makes the app English only. There is no `sw.json` to complete, no key-parity test and no reviewer
sign-off. FP-6.2 is not done.
