# 0010 — Area pages: tabs, forecast "good for", crop status and the map's periods

Status: **Accepted** (Phase 4, 2026-12-16). Decisions confirmed by the owner on 2026-12-16.

## Context

Phase 4 adds four pages next to the advice page: Forecast, Season, Area map and Crops (spec 2.2). The mockup shows them
as tabs of one area. The spec and task list leave a few points open:

- the forecast table's "Good for" column has no rule in spec 2.6;
- the crops page's per-crop status is not defined beyond "water need vs useful rain";
- the mockup's map has a "vs normal" view, but the cron job stores only forecast totals;
- spec 2.3 says area URLs are prerendered, but four more pages × 290 sub-counties would add about 1,160 pages to every
  build.

## Decision

1. **"Good for" (forecast table)** reuses the advice limits in `rules.config.ts`, so it never disagrees with the advice:
   - rain ≥ 15 mm (the Plant rule's heavy-rain day) → "Stay off fields" (Avoid);
   - rain ≥ 1 mm (a rainy day) → "Planting if moist" (Caution);
   - a dry day with a maximum wind ≤ 20 km/h (the Spray rule's "windy" limit) → "Spraying · drying" (Good);
   - a drier but windier day → "Drying" (Good);
   - no rain forecast → "No data".
   The table's note gives these limits and points to the hour-by-hour spray advice, because a day's maximum wind is
   coarser than the Spray rule's hourly check.
2. **Crop status (crops page)** is the Irrigate rule for that crop at the chosen stage. When a heavy-rain or
   fungal-disease warning applies this week, a Good becomes Caution. The reason then starts with the warning (heavy
   rain first, by severity) and the crop's disease note, all of which are about wet weather, followed by the Irrigate
   rule's own sentence. Caution and Avoid from the water balance stay as they are. The stage comes from the URL
   (`?stage=`, default Growing) and applies to every crop; "Any crop" is not listed.
3. **The map shows the next 7 or 16 days only** (`?days=7|16`). The "vs normal" toggle in the mockup is left out: the
   normals are per grid cell, not per county, and one batched call cannot cover them.
4. **Tabs and URLs.** Every area page is `/{tab}/{county}/{sub-county}?lat=&lon=` with `tab` one of advice, forecast,
   season, map and crops. A shared `AreaFrame` draws the header, the tabs, the heading and the content. The tabs keep
   the cell and the page choices (crop, stage, map period and view). A redirect for odd coordinates stays on the same
   tab. On wide screens the tabs are a bar under the header. On phones (≤ 820 px) they are a fixed bottom bar, as in
   the mockup, but with Map and Crops instead of Market and Ask until those pages exist (Phase 5).
5. **Prerendering.** The advice page keeps all 290 sub-counties. The other tabs prerender only the popular areas'
   shells (the home page's towns); every other area renders on its first visit. The shell is the same for every area
   apart from the names, so the cost is one server render per new area and tab.
6. **Season page readings** (FP-4.2). All comparisons use the cell's 1991–2020 normals (FP-2.3) and the season's rain
   from ADR 0009, so the page agrees with the advice page's season card:
   - *Rains started*: the onset day against the quartiles of the usual onset day. Before p25 is "earlier than usual",
     after p75 "later than usual", otherwise "about normal". With no onset yet after p75, it says "later than usual".
   - *Rain so far*: below, inside or above p25–p75 of the rain added up to this day of the season.
   - *Longest dry spell so far*: completed days only (today's rain may still fall), against the quartiles of the
     whole season's longest dry spell. The label says "so far".
   - *Rainy days per month*: days with 1 mm or more. The month in progress counts the past days and then the forecast
     days, marked "so far + forecast". The normal is the median for that month.
   - *Planting windows*: the current season until its usual onset window (p75) has passed, then the next season. The
     window is the usual onset quartiles. The time to harvest is the sum of the crop's FAO-56 stage lengths.
   - *Between seasons*: the next season's band (no line yet), its usual onset, its normal total and its usual longest
     dry spell. No rainy-days chart.
7. **County rain map** (FP-4.3).
   - *Points*: each county's label point (inside the county), not its geometric centroid, which can fall outside a
     county with a ragged or coastal outline. Rounded to the 0.1° grid like every other point sent to Open-Meteo.
   - *Legend*: six steps of `--ramp-1..6`. The 7-day limits are the mockup's (5, 12, 20, 28, 36 mm); the 16-day limits
     are about twice as wide (10, 25, 40, 55, 70 mm). Map values are whole millimetres, as in the mockup.
   - *"Wetter than N of the other 46 counties"* counts the counties with strictly less rain (ties are not "wetter").
   - *Freshness*: the cron job runs at 03:00 UTC (06:00 in Nairobi). A record older than 26 hours, or a missing one, is
     rebuilt on the next visit, so the map survives a missed cron run. If Open-Meteo is down, a record up to 7 days old
     is shown with a note.
   - *Shapes*: projected once by `npm run geo:map` (equirectangular, x scaled by cos of the middle latitude). The
     visitor's sub-county is outlined in the accent colour, as in the mockup, and pinned at its grid point.
   - *jobRuns* are written with the time in the id. Deleting them after 30 days (spec 2.7) needs a Firestore TTL policy
     on the collection, which is set in the Firebase console, not in code.

## Consequences

- Changing a threshold in `rules.config.ts` changes the advice cards and the forecast's "Good for" column together.
- Market and Ask join the bottom bar in Phase 5. Then a phone shows the mockup's five tabs, and Map and Crops move to
  the tab bar only, or the bar grows to seven tabs. That is decided in Phase 5.
