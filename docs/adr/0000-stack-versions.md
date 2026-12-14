# 0000 — Framework version and package manager

Status: **Accepted** (owner, 2026-12-14).

## Context

Spec v2.2 (sections 1.2, 1.3 and FP-0.1) and CLAUDE.md say **Next.js 15 with pnpm**.
The repository was created with create-next-app and already has:

- `next@16.5.1`, `react@19.3.1`, `eslint-config-next@16.5.1`, Tailwind CSS 4.3.3 (via `@tailwindcss/turbopack`)
- **npm** (`package-lock.json`); pnpm is not installed on the dev machine
- `next.config.ts` with `cacheComponents: true` and `partialPrefetching: true` (create-next-app defaults, not in the spec)

## Differences in Next.js 16 that affect the spec

- `middleware.ts` (spec section 1.2) is **deprecated and renamed to `proxy.ts`**. Same features; the file
  and export names change. With the `src/` layout it must live at `src/proxy.ts`.
- Cache Components is on. Server data fetching uses `"use cache"` and `cacheLife`/`cacheTag`.
  It does not use the route-segment `revalidate` exports the spec assumes ("Next.js fetch cache
  revalidate 10800", FP-2.2). See `node_modules/next/dist/docs/app/guides/migrating-to-cache-components.md`.
- Turbopack is the default bundler for `next build`.

## Options

1. **Keep Next 16 + npm** (current). No downgrade. Use `npm run …` wherever the docs say `pnpm …`, and
   apply the two differences above when those tasks come up.
2. **Keep Next 16, switch to pnpm.** Install pnpm, run `pnpm import`, remove `package-lock.json`.
3. **Downgrade to Next 15 + pnpm** to match the spec exactly. This is a major-version change. Next 15 has no
   `proxy.ts`, and `cacheComponents` would have to be removed.

## Decision

Option 1: keep **Next.js 16.5.1 with npm**. Do not downgrade, and do not install pnpm.

- Run `npm run X` wherever the spec or tasks say `pnpm X`.
- Use `src/proxy.ts` instead of `middleware.ts`.
- Use `use cache` + `cacheLife` instead of `revalidate` exports and fetch `revalidate`.
