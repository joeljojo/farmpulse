# FarmPulse — Phase 4: Forecast, season, area map, crops

**Duration:** 1.5 week(s)  
**Scope:** Remaining weather views and comparisons  
**Exit demo:** All weather pages working with real data

Read `CLAUDE.md` and the relevant spec sections before starting. Do the steps in order. After each step, run the check in "Done when", commit with a Conventional Commit message, and stop to report if anything in the spec looks wrong.

## FP-4.1 Forecast page

16-day table with icons, chance bars and “good for” pills; separate 48-hour temperature line and rain bar charts.

**Done when:** Visual check vs mockup; table is keyboard-readable.

## FP-4.2 Season page

Onset detection, cumulative rain vs normal band chart, longest dry spell, rainy days per month paired bars, planting windows, plain-language caption generator.

**Done when:** Caption text changes correctly for below/normal/above (tests).

## FP-4.3 County rain map

Daily Vercel cron /api/cron/area-map fetches 7- and 16-day rain for 47 county centroids in one batched call and stores areaMaps/latest; Kenya county boundary map (default) with a pin for the visitor’s area, grid and table alternatives, legend and wettest/driest lists.

**Done when:** Map loads with one Firestore read; cron run logged.

## FP-4.4 Crops page

For each crop: status for this week, reason, and paired bars of 7-day crop water need vs expected rain.

**Done when:** Numbers match the irrigation rule.
