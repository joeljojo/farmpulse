# 0013 — Performance budget and how it is measured

Status: **Proposed**, for the owner to decide on LCP (2026-12-19). Phase 6, FP-6.3.

## Budget

`scripts/perf/budget.json`, checked by `npm run lighthouse -- <baseUrl> [runs]` on a production build for every page
type (home, advice, forecast, season, map, crops, market, ask):

| Metric | Limit | Why |
|---|---|---|
| LCP | ≤ 2500 ms | FP-6.3 |
| CLS | ≤ 0.1 | Core Web Vitals "good" |
| TBT | ≤ 300 ms | Core Web Vitals "good" is 200 ms on mobile; 300 ms allows for local noise |
| Accessibility score | ≥ 95 | Backs up axe (which runs in every e2e spec) |

## How it is measured

- **Lighthouse 12** via `npx` (13 needs Node 22.19+; no account, no new dependency). Mobile form factor and
  Lighthouse's default **simulated** slow 4G.
- **CPU slowdown calibrated to the machine.** Lighthouse's default 4× assumes a high-end desktop. Its
  docs/throttling.md maps the host's benchmark index (BI) to the multiplier that emulates a mid-tier phone: 4× for a
  high-end desktop (BI 1500–2000), 2× for a low-end desktop or high-end phone (800–1500), 1× for a host that is
  already mid-tier-phone class (125–800). The script measures BI first and picks the multiplier.
  `LH_CPU_SLOWDOWN` overrides it.
- **Median of 3 runs per page.** The development machine's BI swung from 266 to 956 between runs, because the dev
  server and the Firestore emulator run alongside. Single runs were not repeatable: the home page's TBT measured
  5.7 s once and 0.86 s the next time.
- `LH_METHOD=devtools` applies the throttling for real instead of simulating it. It is slower and uses a harsher
  network model (562 ms RTT).

## Changes made for performance

- **Zod in the browser is `zod/mini`.** The schemas the browser parses (last area, place search, locate answer, Ask
  stream events) moved to `zod/mini`: same validation (CLAUDE.md rule 2), smaller bundle. Zod's share of the JS every
  page loads fell from 32 KB to 19 KB gzipped.
- Recharts is only used on the dev kitchen-sink page. Every product chart is a small SVG component, so no page
  loads it.
- Tested and **not kept**: not preloading the Inter font. LCP did not change measurably (home 2.1–2.9 s, advice
  3.0–3.2 s), and the font would swap in visibly later.

## Results (2026-12-19, BI 547 → CPU 1×, simulated, median of 3)

| Page | Perf | A11y | LCP | CLS | TBT |
|---|---|---|---|---|---|
| Home | 97 | 100 | 2604 ms | 0 | 51 ms |
| Advice | 93 | 100 | 3214 ms | 0 | 61 ms |
| Forecast | 95 | 100 | 2935 ms | 0 | 46 ms |
| Season | 95 | 100 | 2969 ms | 0 | 22 ms |
| Area map | 95 | 100 | 2912 ms | 0 | 17 ms |
| Crops | 95 | 100 | 2881 ms | 0 | 10 ms |
| Market | 95 | 100 | 2920 ms | 0 | 24 ms |
| Ask | 96 | 100 | 2778 ms | 0 | 19 ms |

Applied (devtools) throttling gave the same picture: home 2726 ms, advice 2635 ms.

**CLS, TBT and accessibility pass on every page. LCP misses 2.5 s by 0.1–0.7 s.**

## Why LCP is over, and the options

The pages paint early. On the unthrottled trace, the home page's LCP (its heading) is painted at first paint
(617 ms), and the advice page's at 1.18 s. The simulator assumes every request started before that paint had to
finish on slow 4G first. That is about 180 KB of JS (gzipped), and React DOM plus the Next.js runtime are 115 KB of
it. The server is not the bottleneck: every page streams completely in under 0.5 s.

Options for the owner:

1. **Accept with conditions:** CLS, TBT and accessibility pass, and performance scores are 93–97. LCP is
   re-measured on the production URL, where Vercel's CDN and HTTP/2 or HTTP/3 replace this local HTTP/1.1 server.
2. **Keep working on LCP.** The candidates left are smaller: lucide icons, Radix, and the theme toggle's client code,
   about 25 KB gzipped together. They are unlikely to close a 0.7 s gap on the advice page alone.
3. Change the budget's method (for example field data once the app is live) or the threshold. That changes the
   spec's "Done when", so the owner decides.
