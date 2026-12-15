# FarmPulse — Phase 3: Advice engine & advice page

**Duration:** 1.5 week(s)  
**Scope:** Rules for jobs and warnings, crop factors, soil wetness, advice page  
**Exit demo:** Advice page complete for 5 crops and 4 stages

Read `CLAUDE.md` and the relevant spec sections before starting. Do the steps in order. After each step, run the check in "Done when", commit with a Conventional Commit message, and stop to report if anything in the spec looks wrong.

## FP-3.1 Crop table

src/lib/advice/crops.ts: maize, beans, tomatoes, kale, potatoes with Kc per stage, season length, spray and disease notes (en/sw).

**Done when:** Typed table with unit test for stage lookup.

## FP-3.2 Job rules

Put every threshold in src/lib/advice/rules.config.ts and implement Plant, Irrigate, Spray, Harvest & dry, Fertilise in src/lib/advice/rules/*.ts exactly as in section 2.6, each returning {status, reasonKey, values}.

**Done when:** Table-driven tests: 30 cases covering every branch.

## FP-3.3 Warnings

Heavy rain, dry spell, heat, cold, strong wind, fungal-disease risk thresholds from section 2.6, sorted by severity.

**Done when:** Tests for each threshold edge.

## FP-3.4 Soil wetness

Map forecast soil moisture (0–28 cm: 0–7 and 7–28 cm layers weighted 7 : 21, ADR 0001 D1) to Dry/Moist/Wet using the cell’s historical terciles.

**Done when:** Unit test with fixture terciles.

## FP-3.5 Advice page

Build /advice from the mockup: crop/stage selector (URL params), warning bar, today card with verdict, 4 job cards, 16-day rain chart with icons, soil gauge, next-7 vs last-7 table, season mini-meter.

**Done when:** Matches mockup at 390 px and 1440 px; all text in en and sw.
