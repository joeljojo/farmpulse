# FarmPulse

[![CI](https://github.com/joeljojo/farmpulse/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/joeljojo/farmpulse/actions/workflows/ci.yml)

**Free weather-based farm advice for any farm in Kenya.** Choose your area and FarmPulse reads the forecast for
that ~11 km square. It tells you in plain words whether this is a good week to **plant, irrigate, spray or harvest**,
with warnings, a 16-day forecast, this season against the 30-year normal, a county rain map, which crops suit the
week, market prices and an AI assistant. No accounts, no sign-up. It installs on a phone and works offline.

<!-- Production URL: added at launch -->

![Advice page on a phone and on a desktop](docs/screenshots/advice-desktop-light.png)

Demo: [docs/demo/farmpulse-walkthrough.webm](docs/demo/farmpulse-walkthrough.webm) (silent walkthrough, about 1 minute)

## What it does

| Page | What you get |
|---|---|
| **Advice** | Today's verdict, Good / Caution / Avoid for each farm job with the reason, rain for 16 days, soil wetness, next week vs last week |
| **Forecast** | 16 days with a "good for" note, then separate 48-hour temperature and rain charts |
| **Season** | When the rains started, rain so far against the 1991–2020 normal range, dry spells, rainy days |
| **Area map** | Kenya's 47 counties coloured by expected rain; "your county is wetter than N of 46" |
| **Crops** | Five crops: does this week suit them, and the water each needs against the rain expected |
| **Market** | Wholesale prices at the nearest market, month on month, and against other markets |
| **Ask** | Questions about your farm, answered with this area's forecast (5 a day) |
| **About** | Where the data comes from and the exact rules behind every piece of advice |

Every chart has a plain-language caption and a table view. Status always shows as a word and an icon as well as a
colour. English only ([ADR 0002](docs/adr/0002-english-only.md)).

## Privacy

No accounts and no personal data. The browser rounds your location to 0.1° (about 11 km) before anything is sent.
Daily limits use hashes of the IP address and of a random device ID, with a salt that changes every day; the hashes
are deleted after a day ([ADR 0007](docs/adr/0007-rate-limits.md)). Questions and answers are kept for 90 days
without a location.

## How it is built

- **Next.js 16** (App Router, Cache Components, Turbopack) is both the frontend and the backend (route handlers).
- **Cloud Firestore** (Spark plan) is a server-only cache: weather per grid cell for 3 h, normals forever, market
  prices and the county map daily. Security rules deny all client access.
- **Data:** Open-Meteo (forecast, archive, soil moisture, geocoding; CC BY 4.0); county and sub-county boundaries
  from IEBC via OCHA on HDX (CC BY-IGO 3.0), bundled in `public/geo`; WFP market prices via HDX HAPI; Google Gemini
  for Ask. See [docs/data-sources.md](docs/data-sources.md).
- **Advice rules** are simple and transparent. Every threshold is in
  [`src/lib/advice/rules.config.ts`](src/lib/advice/rules.config.ts), which the About page reads too.
- **PWA:** Serwist service worker. The app shell is precached, and pages you open are kept for a week for offline
  reading ([ADR 0012](docs/adr/0012-pwa-offline.md)).
- **Free tiers only:** Vercel Hobby (one cron a day), Firebase Spark, Gemini free tier.

```
src/app/             pages and route handlers (api/*)
src/lib/advice/      the advice engine: rules.config.ts, crops.ts, rules/*.ts
src/lib/integrations/ Open-Meteo, HDX and Gemini adapters (timeouts, retries, fixtures)
src/lib/schemas/     Zod schemas for every input and API response
src/components/      UI, charts (custom SVG), the Kenya map
docs/                spec, ADRs, data sources, UAT results, case study
```

## Running it locally

Needs Node 22, npm, and Java 21+ for the Firestore emulator.

```bash
npm install
cp .env.example .env.local      # fill in what you have; locally the emulator is used regardless
npm run emulators               # Firestore emulator on 127.0.0.1:8080 (project demo-farmpulse)
npm run dev                     # http://localhost:3000
```

Without `GEMINI_API_KEY`, Ask can replay a recorded answer: set `GEMINI_MOCK=1` (ignored on Vercel). Without
`HDX_APP_ID`, the market page shows its "prices unavailable" card (unless prices are already cached).

### Checks

```bash
npm run lint && npm run typecheck && npm test   # before every commit
npm run test:emulator                           # Firestore tests on their own emulator
npm run e2e                                     # Playwright + axe at 390 px and 1440 px (dev server on :3100)
```

The offline (service worker) e2e tests and the Lighthouse budget need a production build:

```bash
npm run build && npm run start -- -p 3200
E2E_BASE_URL=http://localhost:3200 npx playwright test
npm run lighthouse -- http://localhost:3200      # budget in scripts/perf/budget.json (ADR 0013)
```

## Deploying

Vercel (Hobby) with the Git integration. Set these environment variables in the Vercel project
(see [.env.example](.env.example)): `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`,
`CRON_SECRET`, `IP_HASH_SALT`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `HDX_APP_ID`. Never set `GEMINI_MOCK` there.

In Firebase, deploy `firestore.rules` (deny all) and add TTL policies on the `expireAt` field for `aiAnswers`,
`aiFeedback`, `rateLimits` and `jobRuns`.

## Documentation

- [docs/spec.pdf](docs/spec.pdf): the specification; [docs/tasks](docs/tasks): the build plan, phase by phase
- [docs/adr](docs/adr): every decision where the build differs from or interprets the spec
- [docs/uat](docs/uat): UAT results and the sign-off form
- [docs/case-study.md](docs/case-study.md): how and why FarmPulse was built this way

Advice is guidance only. Check with an extension officer before big decisions.
