# 0001 — API spike: confirmed parameters and differences from the spec

Status: **Accepted** (D1 confirmed by the owner on 2026-12-15).
Date: 2026-12-15. Scripts: `scripts/spike/*.ts` (run with `node --experimental-strip-types`).
Fixtures: `src/lib/integrations/__fixtures__/`. Demo cell: Gatundu (-1.0, 36.9), which lies in Gatundu South; Gatundu North is (-0.9, 36.8) (ADR 0005).

## Confirmed (works as the spec says)

| API | Call | Result |
| --- | --- | --- |
| Open-Meteo forecast | `GET api.open-meteo.com/v1/forecast` with every daily, hourly and current variable in spec 2.5, `past_days=7`, `forecast_days=16`, `timezone=Africa/Nairobi` | 200, ~35 KB, 1.5–2.7 s. 23 days (7 past + 16) and 552 hours. No nulls except the last 20 hourly soil values |
| Open-Meteo batch | Same endpoint, comma-separated `latitude`/`longitude`, `daily=precipitation_sum`, `forecast_days=16` | 200. Returns a **JSON array**, one object per point, in input order. A 47-point query is ~700 characters, which is fine for GET |
| Open-Meteo archive | `GET archive-api.open-meteo.com/v1/archive`, 1991-01-01 → 2020-12-31, `daily=precipitation_sum` | 200, 10,958 days, no nulls, ~194 KB, 5.7–7.0 s |
| Open-Meteo geocoding | `GET geocoding-api.open-meteo.com/v1/search?name=…&count=8&language=en&countryCode=KE` | 200, ~0.2 s |
| HDX HAPI | `GET hapi.humdata.org/api/v2/food-security-nutrition-poverty/food-prices-market-monitor?location_code=KEN&output_format=json&limit&offset&app_identifier` | Path **confirmed** in the OpenAPI document (HAPI v0.9.16). 200, `{ "data": [...] }` |
| Gemini | `POST generativelanguage.googleapis.com/v1beta/models/{MODEL}:streamGenerateContent?alt=sse`, header `x-goog-api-key`, `systemInstruction`, `contents`, `generationConfig {temperature: 0.3, maxOutputTokens: 600}` | 200 `text/event-stream`. First chunk 0.8 s, total 1.4 s, 9 events. `finishReason: STOP` |

Units returned: temperatures °C, rain and ET₀ mm, wind km/h, `sunshine_duration` in **seconds**, soil moisture in m³/m³,
`precipitation_probability_max` in %, `weather_code` as a WMO code.

## Differences and findings

### Open-Meteo

1. **Soil-moisture layers: which comparison is fair (spec 2.5, "Verify in Phase 0").** See decision D1.
   - The forecast API **also serves the archive's layers** (`soil_moisture_0_to_7cm`, `soil_moisture_7_to_28cm`) for the
     full 16 days.
   - Over **39 overlapping past days**, forecast-API values at 0–7/7–28 cm were **identical** to the archive (mean and maximum
     difference 0.000 m³/m³). The spec's thin layers, weighted to 0–27 cm, differed by a mean of 0.002 and up to 0.010 m³/m³,
     against a range of 0.29–0.45 m³/m³ (`soil-comparison.json`).
2. **The archive has daily soil means.** `daily=soil_moisture_0_to_7cm_mean,soil_moisture_7_to_28cm_mean` for 30 years
   returns 268 KB in ~3 s. The spec's literal request (**hourly**, 30 years) would be ~8 MB per cell. Daily means are
   enough for terciles.
3. **Archive calls are slow.** 30-year requests took 3–7 s. One cold request did not finish within 60 s, and the retry took
   3 s. The 8 s adapter timeout in spec 2.5 is too tight for the archive. Use 60 s with retries for archive calls. Normals
   are computed once per cell and cached forever, so this does not affect page speed.
4. **The grid point differs from the requested point.** For (-1.0, 36.9) the model returns (-0.949, 36.892). Keep our own
   0.1° `cellId` as the cache key, and treat the returned coordinates as information only.
5. **The forecast tail is incomplete.** All hourly soil values are `null` for the last ~20 hours of day 16. Adapters and
   rules must accept `null` in hourly series.
6. **`current` is 15-minute data** (`interval: 900`).
7. **Geocoding is not a prefix search.** "Gatu" returns Gatuya, Gatuto, Gaturi… and Gatundu only 8th. `admin2` is empty for
   Kenyan results. FP-1.3's "Gatu lists Gatundu North first" must come from the bundled sub-county index (Fuse.js), with
   geocoding as a supplement, which is already the spec's design. `language=sw` is not needed (ADR 0002).

### HDX HAPI

8. **The app identifier needs its base64 padding.** Without the trailing `=` HAPI answers `403 {"error":"Invalid app
   identifier"}`. The adapter pads it, and the owner fixes the value in `.env.local` and on Vercel.
9. **Pagination is required.** Kenya has more than 2,000 rows (pages of 1,000). Filter instead of paging everything: the
   endpoint accepts `admin1_name`, `admin2_name`, `market_name`, `market_code`, `commodity_name`, `start_date` and `end_date`.
10. **A market list endpoint exists**, not mentioned in the spec: `GET /api/v2/metadata/wfp-market?location_code=KEN` lists 280
    markets, 279 with lat/lon. Use it for "nearest market by distance". The nearest to Gatundu is **Dandora (Nairobi), 28 km**,
    then Mathare 29 km and Nairobi 32 km. This satisfies FP-5.1's "Gatundu → Nairobi market" if read as "a Nairobi market".
    The adapter should choose the nearest market **that has recent prices**. *(Superseded by ADR 0011 §1: Dandora has no prices since 2024; Gatundu gets Kangemi, Nairobi.)*
11. **Data shape.** Fields: `market_code, market_name, admin1_name, admin2_name, commodity_name, commodity_category, unit,
    currency_code (KES), price_flag, price_type, price, lat, lon, reference_period_start/end`. Prices are monthly, dated the
    15th. The latest Kenya-wide month is **2026-11**. Nairobi has data from 2017.
12. **Commodity names vary between markets** ("Maize", "Maize (white)", "Maize (white, dry)"; "Beans", "Beans (dry)", "Beans
    (kidney)"; "Milk (cow, fresh)" / "(pasteurized)" / "(UHT)"), and units vary (KG, L, 200 G). FP-5.1 needs a small mapping
    to the app's commodities.
13. **One odd record:** "Kitengela (Kajiado)" is listed under `admin1_name` Nairobi. Do not rely on the `admin1` label for
    distance or naming.

### Gemini

14. **`gemini-3.5-flash-lite` is available to this key** (`version 3.5-flash-lite-07-2026`, 1,048,576 input / 65,536 output
    tokens). Proposed `GEMINI_MODEL` value.
15. **`models.get` does not list `streamGenerateContent`** in `supportedGenerationMethods` (only `generateContent`,
    `countTokens`, `createCachedContent`, `batchGenerateContent`), but streaming works. Do not gate streaming on that list.
16. **Each SSE event** is `data: {candidates, usageMetadata, modelVersion, responseId}`. The text is in
    `candidates[0].content.parts[].text`. The final event has `finishReason` and the token counts (88 prompt + 106 answer
    tokens here). `usageMetadata.serviceTier` was `"standard"`. That does not show whether the call used the free tier;
    check usage in AI Studio.
17. **The key format differs from the classic one.** The key is 53 characters, not the classic 39-character `AIza…`. It works
    in the `x-goog-api-key` header.

## Decisions

- **D1 — Soil wetness uses 0–28 cm on both sides (Accepted by the owner).** Request `hourly=soil_moisture_0_to_7cm,soil_moisture_7_to_28cm`
  from the forecast API instead of the four thin layers, and compare their thickness-weighted mean (7 : 21) with terciles of
  the archive's **daily** 0–7/7–28 cm means for 1991–2020. Reason: same layers and same source, shown identical over 39 days.
  This changes the FP-2.1 hourly variable list and the FP-3.4 wording ("0–27 cm weighted" → "0–28 cm weighted"). The
  Dry/Moist/Wet rule itself is unchanged.
- **D2 — Archive adapter timeout 60 s** with retries, instead of 8 s. Normals only.
- **D3 — HDX adapter pads `app_identifier`**, filters by area, market and dates, and uses `metadata/wfp-market` for the
  nearest market.
- **D4 — `GEMINI_MODEL=gemini-3.5-flash-lite`.**
