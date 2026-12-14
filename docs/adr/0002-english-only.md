# 0002 — English only

Status: **Accepted** (owner, 2026-12-14).

## Context

The spec asks for English and Kiswahili everywhere: `next-intl`, `app/[locale]/` routes, `messages/sw.json`,
FR-FP-11, and Kiswahili AI answers. No task in P0–P6 ever set up the language routing, and FP-1.5's example
URL (`/advice/kiambu/gatundu-north`) has no language prefix.

## Decision

The app is **English only**.

- No `next-intl` and no `[locale]` route segment. Pages live directly under `src/app/`, for example
  `src/app/advice/[county]/[subcounty]/page.tsx`.
- All UI strings go in `messages/en.json` so the copy stays in one place. There is no `sw.json`.
- Open-Meteo geocoding is always called with `language=en`.
- The Gemini system prompt says to answer in English. The "match the user's language" rule is dropped.

## What this overrides

The following no longer apply. Read "en/sw" as "en" wherever it appears:

- Spec 1.3 (next-intl), 1.4 (`app/[locale]/`, `sw.json`), 1.2 (locale handling in middleware/proxy)
- FR-FP-10 (language matching only; the other AI requirements stand), FR-FP-11
- UAT-FP-13 (rewrite it as an English question) and UAT-FP-15 (dropped)
- FP-3.1 crop notes: English only. FP-3.5 "Done when": English text only
- P5 exit demo "assistant answers in sw": English instead
- FP-6.2 Kiswahili review: dropped
