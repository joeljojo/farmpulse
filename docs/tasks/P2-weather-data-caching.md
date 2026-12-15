# FarmPulse — Phase 2: Weather data & caching

**Duration:** 1 week(s)  
**Scope:** Open-Meteo adapters, Firestore cache, normals, rate limiting  
**Exit demo:** Forecast and normals load in under 1 s from cache

Read `CLAUDE.md` and the relevant spec sections before starting. Do the steps in order. After each step, run the check in "Done when", commit with a Conventional Commit message, and stop to report if anything in the spec looks wrong.

## FP-2.1 Forecast adapter

openMeteo.forecast(cell): daily + hourly + current variables from section 2.5, past_days=7, forecast_days=16, timezone Africa/Nairobi; Zod-validated; 8 s timeout, 2 retries.

**Done when:** Fixture test maps the response to WeatherBundle.

## FP-2.2 Cache layer

getWeather(cellId): read weatherCells/{cellId}; if older than 3 h fetch, write, return. Single-flight per cell so parallel requests share one fetch. Also Next.js fetch cache revalidate 10800.

**Done when:** Two parallel requests trigger one upstream call (test).

## FP-2.3 Normals

openMeteo.archive(1991–2020) for the cell; compute per-day-of-season cumulative rain percentiles (25/50/75), rainy-day counts per month, soil-moisture terciles (daily 0–7/7–28 cm means, 0–28 cm weighted, ADR 0001 D1); archive timeout 60 s (D2); store normals/{cellId} permanently.

**Done when:** Unit test on a fixture produces sensible curves; second call is a cache hit.

## FP-2.4 Rate limiting

Token bucket per hashed IP (SHA-256 with daily salt) in rateLimits/{date_hash}; 60 weather requests/hour, 5 AI questions/day.

**Done when:** Exceeding the limit returns 429 with a friendly message.

## FP-2.5 Graceful degradation

If upstream fails, serve stale cache with an “updated X hours ago” banner; if nothing cached, show a helpful error card.

**Done when:** MSW fault-injection test shows banner, no crash.
