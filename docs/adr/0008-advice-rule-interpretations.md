# 0008 — How the advice rules in spec 2.6 are read

Status: **Accepted**. The owner decided items 1–3 on 2026-12-16 (FP-3.1). Items 4 onwards fill gaps in the spec without
changing a threshold; all values live in `src/lib/advice/rules.config.ts`.

## Owner decisions

1. **Irrigate when rain covers less than 50 % of crop water use.** Spec 2.6 leaves the Avoid column as "--" and says
   the card shows "Irrigate X mm". The card shows **Avoid** with the text "Irrigate X mm": the crop is short of water.
2. **"Any crop".** The mockup's crop chips include "Any crop", which spec 2.6 does not cover. It uses the FAO-56
   reference crop, **Kc = 1.0** (water use = ET₀), and the stage selector is hidden for it.
3. **Harvest & dry** (next 5 days). "2 dry days" (Caution) and "rain on most of the next 5 days" (Avoid) overlap.
   The rule goes by the **longest run of dry days**: 3+ in a row is Good, 2 in a row is Caution, otherwise Avoid.

## Readings of the spec (no thresholds changed)

4. **Days.** Day 0 is today in Africa/Nairobi. "The next N days" means today and the N − 1 days after it. A dry day has
   less than 1 mm (spec 2.6); a missing value is neither dry nor rainy.
5. **Plant.** The current season is the long rains (1 Mar + 92 days) or the short rains (1 Oct + 92 days). Outside them,
   "season not started" applies (Avoid). Onset uses the season's rain so far plus the forecast; where the 30-day
   dry-spell check runs past the forecast, it uses the days available. A dry gap is the longest dry run in the next 16
   days. "Heavy rain within 3 days" means a day with ≥ 15 mm from today to today + 3. When the soil state is not known
   yet (normals still being computed), the rule cannot say Good and gives Caution.
6. **Irrigate.** Crop water use and useful rain are summed over the next 7 days. Days with a missing ET₀ or rain value
   are left out of both sums.
7. **Spray.** Spraying windows are the daylight hours 06:00–18:00 from now to the end of day 2. A window is *calm* below
   15 km/h, *windy* at 15–20 km/h and *too windy* above 20 km/h. "No rain for the next 24 h" and "rain within 6 h" use the
   dry-day limit: less than 1 mm in total over those hours. Good: a calm window with no rain in 24 h. Caution: a calm or
   windy window with no rain in 6 h. Avoid: none.
8. **Fertilise.** Avoid: heavy rain (≥ 20 mm) in the next 48 hours. Good: Moist soil and less than 1 mm in the next 48
   hours. Otherwise Caution (light rain expected, or the soil is Dry or Wet).
9. **Warnings.** Heavy rain, heat, cold, strong wind and fungal-disease risk look at the next 7 days; the dry spell looks
   at the whole 16-day forecast and only during a season. "Heavy rain" is ≥ 20 mm over two days in a row or ≥ 15 mm in
   one day. Fungal-disease risk needs 3 days (not necessarily in a row) with ≥ 10 hours of RH ≥ 85 % at 15–25 °C.
   Warnings are sorted by a fixed severity order in the config, then by the first day affected.
10. **When this season's rain is not known** (ADR 0009), Plant cannot tell whether the rains have started: a forecast
    10+ day dry spell is still Avoid; otherwise it gives Caution ("check that the soil is moist").

## Display rules (no advice threshold)

11. **Today's verdict** (mockup "Good day for field work and spraying") reuses the thresholds above: ≥ 15 mm of rain today
    is Avoid, a rainy day (≥ 1 mm) is Caution, otherwise Good, with "and spraying" only if today still has a Good spray
    window.
12. **"Next 7 days vs last 7 days"** calls a change "Similar" under 5 mm of rain, 1 rainy day or 1 °C
    (`rulesConfig.compare`). Changes are words with an arrow, in info blue (grey for "Similar"), never green or red,
    because more rain or heat is not better in itself (spec 1.7).
13. **Heavy days on the rain chart** use the same 15 mm as the rules (the mockup's legend said 10 mm), so the chart and
    the advice agree (spec 2.9).
14. **Season so far** compares the rain since the season start with the 25th–75th percentile of 1991–2020 by the same
    day of the season: below, normal or above.
