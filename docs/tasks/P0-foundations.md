# FarmPulse — Phase 0: Foundations

**Duration:** 0.5 week(s)  
**Scope:** Repository, tooling, Firebase (Spark) project, emulator, CI, design tokens, API spike  
**Exit demo:** Empty app on a Vercel preview URL; CI green

Read `CLAUDE.md` and the relevant spec sections before starting. Do the steps in order. After each step, run the check in "Done when", commit with a Conventional Commit message, and stop to report if anything in the spec looks wrong.

## FP-0.1 Scaffold the app

Create the farmpulse repository with a single Next.js 15 app (App Router, TS strict, Tailwind v4, pnpm) and the folder layout in section 1.4.

**Done when:** `pnpm build` and `pnpm lint` pass.

## FP-0.2 UI kit and tokens

Init shadcn/ui in src/components/ui. Map the FarmPulse 60/30/10 tokens (light + dark) from section 1.8 to CSS variables. Add a /dev/kitchen-sink page with buttons, cards, pills and the chart components.

**Done when:** Kitchen-sink renders in both themes; axe shows no contrast errors.

## FP-0.3 Firebase server access

src/lib/firebase/admin.ts: Admin SDK singleton (credentials from env on Vercel, emulator locally). firestore.rules = deny all client access. Firestore emulator in firebase.json.

**Done when:** Vitest writes and reads a cache doc on the emulator.

## FP-0.4 CI and Vercel

GitHub Actions: lint, typecheck, unit tests, emulator tests, build. Connect the repo to Vercel (Hobby); set env vars; preview deployments on PRs.

**Done when:** PR shows green checks and a preview URL.

## FP-0.5 API spike

scripts/spike/*.ts calls every endpoint in section 2.5 once (Open-Meteo forecast with past_days, archive, geocoding; HDX food prices; Gemini). Save responses as fixtures; note differences in docs/adr/0001-api-spike.md.

**Done when:** Fixtures committed; ADR lists confirmed parameters.
