# 0009 — This season's rain comes from one more Open-Meteo call per cell

Status: **Accepted** (FP-3.5, 2026-12-16).

## Context

The Plant rule needs to know whether the season's rains have started (spec 2.6 onset rule: 20 mm over 3 days from
1 Mar or 1 Oct, with no 10-day dry spell in the next 30 days), and the advice page shows "Season so far" against the
normal range. Both need daily rain from the season start to today: up to 92 days.

The cached `WeatherBundle` (spec 2.7) holds only 7 past days. Spec 2.5 lists no call that gives the season so far, and
spec 2.8's `/api/season` ("season-to-date vs normal") does not say where the data comes from.

## Decision

- One extra request per grid cell: the **same Open-Meteo forecast endpoint** with `daily=precipitation_sum`,
  `past_days=92` (Open-Meteo's maximum and a season's length) and `forecast_days=1`. It comes from the same model as the
  bundle's past days, so the two agree where they overlap.
- Cached in Firestore `recentRain/{lat_lon}` for **12 hours**. When Open-Meteo fails, a copy up to **6 days** old is
  used: the bundle's own 7 past days fill in the most recent days, and where the two overlap the bundle wins.
- When neither is available, the season's rain is "not known": the Plant card says so (Caution, "check that the soil is
  moist"), the season card says the rain so far is not available, and the rest of the page works as normal.
- The same record will serve the season page and `/api/season` in Phase 4.

The archive API was not used: it lags by about 5 days, uses another model (ERA5) than the forecast, and its requests
are slow (ADR 0001 §3).

## Consequences

- About 120 cells × 2 refreshes a day = 240 more Open-Meteo requests a day. A 93-day, one-variable request counts as a few
  calls under Open-Meteo's weighting, so the total stays well below 10,000 a day.
- Firestore: one more read per advice page view and at most 2 writes per cell a day, well inside the free tier (spec
  2.7 estimates a tenth of it).
- Normals are never computed while the page waits: the page reads them from the cache only, and a missing record is
  computed after the response (`after()`), so the next visit has it. Until then the soil gauge and the normal range say
  they are being worked out.
