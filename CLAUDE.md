# CLAUDE.md — FarmPulse

## What this repo is
FarmPulse is a free, PUBLIC Next.js 16 app (no user accounts). A visitor chooses a location and gets weather-based
farm advice (Plant / Irrigate / Spray / Harvest), warnings, forecast, season vs normal, a Kenya county rain map,
crop fit, market prices and an AI Q&A. Next.js is the frontend AND backend. Firestore (Firebase Spark plan) is a
server-only cache. Hosting: Vercel Hobby. Spec: docs/spec.pdf. Mockups: docs/mockups/. Tasks: docs/tasks/P*.md.

## Commands
Package manager: npm (ADR 0000). Where the spec or tasks say `pnpm X`, run `npm run X`.
npm install
npm run emulators             # Firestore emulator on 127.0.0.1:8080 (needs Java 21+), project demo-farmpulse
npm run dev                   # uses the emulator outside production, even if .env.local has real keys
npm run lint && npm run typecheck && npm test   # must pass before every commit
npm run test:emulator         # starts the emulator, runs tests/**/*.emulator.test.ts, stops it
npm run e2e                   # Playwright (+ axe), dev server on port 3100

## Where things live
src/lib/advice/rules.config.ts   all advice thresholds (single source of truth; About page reads it too)
src/lib/advice/crops.ts          crop water factors per stage (FAO-56)
src/lib/advice/rules/*.ts        one file per job (plant, irrigate, spray, harvest, fertilise) + warnings
src/lib/integrations/            open-meteo, hdx, gemini adapters

## Rules you must follow
1. One task step at a time from docs/tasks. Run its "Done when" check, then commit (Conventional Commits).
   Never add Co-Authored-By (or other AI attribution) trailers to commit messages or PR descriptions.
2. TypeScript strict; validate all inputs and API responses with Zod (src/lib/schemas).
3. No accounts, no auth, no personal data. Never store raw IP addresses. Round the location to 0.1° in the browser; never send or store exact coordinates.
4. Firestore is server-only: rules deny all client access. Use the Admin SDK in route handlers / server components.
5. External APIs only via src/lib/integrations adapters (timeout, retry, cache, fixtures). Never call them from the browser.
6. Cache first: weather 3 h per grid cell, normals forever, market prices daily, area map daily.
7. Charts: one message per chart, same unit per chart, no dual axes, plain-language caption, table view,
   words + icons not colour alone, direction-aware "best", county data on the real Kenya map. Follow spec section 1.7.
8. English only (ADR 0002): all UI strings in messages/en.json. Ignore en/sw and Kiswahili mentions in the spec and tasks.
9. Design tokens only (CSS variables); respect the 60/30/10 colour roles in spec section 1.8.
10. Stay on free tiers: no paid services, no billing changes, Vercel cron at most once a day.
11. STOP and ask the owner before: adding a dependency that needs an account or billing, deleting data,
    changing advice thresholds or rules, or deviating from the spec.
12. If an API differs from the spec, record it in docs/adr/ and continue with the verified behaviour.

## Definition of done
- Lint, typecheck, unit and e2e tests green; axe clean; works at 390 px and 1440 px, light and dark
- UI strings in messages/en.json; captions and table views on charts; docs/ADR updated if a decision changed
