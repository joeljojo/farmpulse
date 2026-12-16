# Data sources

Every external dataset FarmPulse uses, its licence, and the attribution it needs. The About page shows these
attributions.

## Kenya county and sub-county boundaries

| | |
|---|---|
| Dataset | Kenya – Subnational Administrative Boundaries (COD-AB), admin1 (counties) and admin2 (sub-counties) |
| Source | Independent Electoral and Boundaries Commission (IEBC), maintained by OCHA, published on HDX |
| URL | https://data.humdata.org/dataset/cod-ab-ken (resource `ken_admin_boundaries.geojson.zip`) |
| Licence | **Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO 3.0)**, http://creativecommons.org/licenses/by/3.0/igo/legalcode |
| Boundaries valid from | 2019-10-31 (HDX dataset last modified 2026-12-08) |
| Downloaded | 2026-12-15 |
| Used for | County map (spec 1.7), point-in-polygon locate (FP-1.2), sub-county search (FP-1.3) |

**Attribution to show:** "Boundaries: IEBC via OCHA, published on HDX (data.humdata.org/dataset/cod-ab-ken),
CC BY-IGO 3.0. Simplified." Each file in `public/geo` carries the same text in a top-level `attribution` field.

### What is in `public/geo`

| File | Contents | Size |
|---|---|---|
| `ken-counties.geojson` | 47 counties: `pcode`, `name`, `slug` | 108 KB |
| `ken-subcounties.geojson` | 290 sub-counties: `pcode`, `name`, `slug`, `countyPcode`, `county`, `countySlug` | 275 KB |
| `ken-areas.json` | Index of the same counties and sub-counties with a label point (`lat`, `lon`) each, plus a coarse Ilemi Triangle outline (`fallbackRegions`) | 48 KB |
| | **Total** (budget 600 KB) | **430 KB** |

### How the files were made

Rebuild with `npm run geo:build -- <dir>`, where `<dir>` holds the unzipped `ken_admin1.geojson` and
`ken_admin2.geojson`. The script, [scripts/geo/build-boundaries.mjs](../scripts/geo/build-boundaries.mjs), uses
mapshaper to:

1. **Drop the Ilemi Triangle.** The admin1 file has 48 features: the 47 counties and the disputed Ilemi Triangle
   (pcode `XIT`, one admin2 feature). The spec counts 47 counties, so it is not drawn or named as an area. Its
   outline is kept, coarsely, in `ken-areas.json` (`fallbackRegions`) so that locate (FP-1.2) treats a point
   there as in Kenya and gives it the nearest sub-county label point, which is in Turkana. See ADR 0004.
2. **Simplify** with weighted Visvalingam, keeping 6 % of removable vertices for counties and 5 % for
   sub-counties, with `keep-shapes` so small areas and islands survive, then `-clean`.
3. **Round coordinates to 0.001°** (about 110 m). Visitors are rounded to 0.1° (about 11 km), so this costs nothing.
4. **Keep only codes and names**, and add URL slugs (`Murang'a` → `muranga`, `Gatundu North` → `gatundu-north`).
   Every `county/sub-county` path is unique.
   **Spelling fixes:** the source spells one Meru sub-county (pcode `KEN.012.008`) "Cental Imenti". The script
   corrects it to "Central Imenti" (`/advice/meru/central-imenti`), matching its neighbours North and South Imenti.
   Fixes live in `NAME_FIXES`, keyed by pcode; the build fails if the source name changes, so a fix is never
   applied to the wrong area.
5. **Make label points** with mapshaper's `-points inner` on the full-detail shapes. The task calls these
   "centroids". An inner point is used instead because it always lies inside the area, while a true centroid can
   fall in the sea or a lake for coastal and lakeside areas such as Mombasa, Lamu and Kisumu.

**Accuracy check (2026-12-15):** of the 4,742 points on the 0.1° grid that fall in Kenya, 50 (1 %) resolve to a
neighbouring sub-county after simplification. All of them lie on a border. Keeping 8 % of vertices fixed only 12
of them and added 110 KB, so 5 % was kept. All 337 label points lie inside their simplified polygon.

## Open-Meteo geocoding (town and village search)

| | |
|---|---|
| API | `GET https://geocoding-api.open-meteo.com/v1/search?name=…&count=10&language=en&countryCode=KE` |
| Data | GeoNames place names, served by Open-Meteo |
| Licence | Open-Meteo data: **CC BY 4.0**, free for non-commercial use, no key. GeoNames: CC BY 4.0 |
| Attribution to show | "Weather and place search: Open-Meteo (CC BY 4.0)" |
| Used for | `GET /api/places` (FP-1.3), after the bundled sub-county matches |
| Caching | 30 days per query (spec 2.5): `/api/places` answers with `s-maxage=30 days` so Vercel's CDN keeps it, and the adapter keeps up to 500 queries in memory. If geocoding fails, the answer has sub-counties only and is cached for 60 s |

Each town's coordinates are rounded to the 0.1° grid and located with the bundled boundaries, so a town is shown
with its sub-county ("Gatura · Gatanga, Murang'a County").

## Open-Meteo forecast (weather for a grid cell)

| | |
|---|---|
| API | `GET https://api.open-meteo.com/v1/forecast` with the daily, hourly and current variables of spec 2.5, `past_days=7`, `forecast_days=16`, `timezone=Africa/Nairobi` |
| Soil layers | `soil_moisture_0_to_7cm` and `soil_moisture_7_to_28cm`, weighted 7 : 21 to 0–28 cm, instead of the spec's four thin layers (ADR 0001 D1) |
| Licence | **CC BY 4.0**, free for non-commercial use, no key |
| Attribution to show | "Weather and place search: Open-Meteo (CC BY 4.0)" |
| Adapter | [src/lib/integrations/open-meteo.ts](../src/lib/integrations/open-meteo.ts): 8 s timeout, 2 retries, Zod-validated, mapped to a `WeatherBundle` ([src/lib/schemas/weather.ts](../src/lib/schemas/weather.ts)) |
| Privacy | Only the 0.1° cell is sent (the adapter refuses anything else) |

The model's grid point differs from the cell (for -0.9, 36.8 it answers -0.879, 36.792); the cell stays the cache
key. Hourly soil values are `null` for the last ~20 hours of day 16, so every forecast value may be `null`.

## Open-Meteo forecast, past 92 days (this season's rain so far)

| | |
|---|---|
| API | Same endpoint with `daily=precipitation_sum`, `past_days=92`, `forecast_days=1`, `timezone=Africa/Nairobi` (ADR 0009) |
| Used for | The onset rule (Plant: "have the rains started?"), "Season so far" on the advice page and the season page |
| Caching | `recentRain/{cellId}` for 12 h; a copy up to 6 days old if Open-Meteo fails, merged with the bundle's own 7 past days |
| Adapter | `recentRain()` in [src/lib/integrations/open-meteo.ts](../src/lib/integrations/open-meteo.ts); loader [src/lib/weather/recent-rain.ts](../src/lib/weather/recent-rain.ts) |

## Open-Meteo forecast, 47 county points (county rain map)

| | |
|---|---|
| API | Same endpoint, **one batched request**: `latitude` and `longitude` as comma-separated lists of 47 points, `daily=precipitation_sum`, `forecast_days=16`, `timezone=Africa/Nairobi`. The answer is a JSON array, one entry per point, in order |
| Points | Each county's label point from `ken-areas.json` (a point inside the county, so coastal counties never fall in the sea), rounded to the 0.1° grid |
| Used for | The county rain map (FP-4.3): 7- and 16-day totals and ranks |
| Caching | Firestore `areaMaps/latest`, rebuilt by the daily Vercel cron (`/api/cron/area-map`, 03:00 UTC); rebuilt on a visit if missing or older than 26 h; a copy up to 7 days old if Open-Meteo fails. Every cron run is logged in `jobRuns` |
| Adapter | `countyRain()` in [src/lib/integrations/open-meteo.ts](../src/lib/integrations/open-meteo.ts): 15 s timeout, 2 retries; refuses an answer with fewer entries than points. Loader [src/lib/map/area-map.ts](../src/lib/map/area-map.ts) |
| Map shapes | `npm run geo:map` projects the county and sub-county boundaries once to SVG paths in [src/lib/map/kenya-map.json](../src/lib/map/kenya-map.json) (server-only; the page sends the 47 county paths and the visitor's sub-county outline) |

## Open-Meteo historical archive (1991–2020 normals)

| | |
|---|---|
| API | `GET https://archive-api.open-meteo.com/v1/archive?start_date=1991-01-01&end_date=2020-12-31&daily=precipitation_sum,soil_moisture_0_to_7cm_mean,soil_moisture_7_to_28cm_mean&timezone=Africa/Nairobi` |
| Data | ERA5 / ERA5-Land reanalysis, served by Open-Meteo. About 330 KB per cell; a cold request can take over a minute, so the adapter waits 60 s and retries twice (ADR 0001 D2) |
| Licence | **CC BY 4.0** (Open-Meteo); ERA5 contains modified Copernicus Climate Change Service information |
| Caching | Computed once per cell and kept in `normals/{cellId}` forever (about 6 KB). A new `NORMALS_VERSION` recomputes them |
| Code | [src/lib/weather/normals.ts](../src/lib/weather/normals.ts), with season arithmetic in [src/lib/advice/season.ts](../src/lib/advice/season.ts) and thresholds in [src/lib/advice/rules.config.ts](../src/lib/advice/rules.config.ts) |

What is computed, for each of the 30 years:

- **Cumulative rain** from the season start (long rains 1 March, short rains 1 October, 92 days each), then the
  25th, 50th and 75th percentile for each day of the season. The band between the 25th and 75th is the "normal
  range (middle half of 1991–2020)" on the season chart.
- **Onset** by the spec 2.6 rule: the first day from the season start whose 3 days bring at least 20 mm, with no
  run of 10 or more dry days (< 1 mm) in the 30 days after it. Years where the rains never start within the season
  are kept as "no onset". The usual onset is the 25th–75th percentile of the onset day.
- **Longest dry spell** in the season, as quartiles.
- **Rainy days** (≥ 1 mm) in each calendar month: mean and quartiles.
- **Soil moisture**, daily 0–28 cm weighted mean: the tercile limits (Dry / Moist / Wet) and the observed range.

Example, Gatundu North (-0.9, 36.8): long rains usually bring 254–403 mm and start around 24 March; short rains
154–338 mm, starting around 22 October (no onset in 5 of 30 years); April has the most rainy days (about 23).

## HDX HAPI food prices (market prices)

| | |
|---|---|
| API | `GET https://hapi.humdata.org/api/v2/food-security-nutrition-poverty/food-prices-market-monitor?location_code=KEN&price_type=Wholesale&start_date={first month}-01&output_format=json&limit=10000&offset=0&app_identifier=…` |
| Data | WFP market monitoring, monthly prices dated the 15th, in KES. Kenya's wholesale series come from 5 markets (Kangemi and Wakulima in Nairobi, Kibuye in Kisumu, Eldoret, Kathonzweni); two years are about 330 rows (~190 KB, under 2 s) |
| Licence | WFP data on HDX; credited on the page ("Source: WFP market monitoring via HDX") |
| Used for | The Market page (FP-5.1): maize, beans (rosecoco), tomatoes and Irish potatoes in their bags or crates; maize per kg across markets (ADR 0011) |
| Caching | Firestore `markets/ken-wholesale`, the last 24 months for all wholesale markets; refreshed on the first visit after it is a day old (no cron); a copy up to 30 days old if HDX fails |
| Adapter | `wholesalePrices()` in [src/lib/integrations/hdx.ts](../src/lib/integrations/hdx.ts): 20 s timeout, 1 retry, pages of 10,000; pads `HDX_APP_ID` to whole base64 blocks (ADR 0001 D3). Loader [src/lib/market/prices.ts](../src/lib/market/prices.ts) |

## Gemini API (Ask FarmPulse)

| | |
|---|---|
| API | `POST https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:streamGenerateContent?alt=sse`, key in the `x-goog-api-key` header; `systemInstruction`, `contents`, `safetySettings`, `generationConfig {temperature: 0.3, maxOutputTokens: 600}` |
| Model | `GEMINI_MODEL` (ADR 0001 D4: `gemini-3.5-flash-lite`), free tier on a project with no billing |
| Safety | Harassment, hate speech, sexually explicit and dangerous content blocked at "medium and above". A blocked question or answer ends the stream with `blocked: true` |
| Stream | Server-sent events separated by CRLF blank lines; each `data:` is JSON with `candidates[0].content.parts[].text`; the last has `finishReason` and token counts |
| Adapter | `streamGemini()` in [src/lib/integrations/gemini.ts](../src/lib/integrations/gemini.ts): 30 s for the whole answer, one retry on 429/5xx before anything has streamed. Server-only; never called from the browser |
| Caching | `aiAnswers/{hash}` for a day: the same question for the same cell, day, crop and stage (ADR 0011 §4). Questions and answers for feedback go in `aiFeedback`, 90 days, without location, IP or device |
