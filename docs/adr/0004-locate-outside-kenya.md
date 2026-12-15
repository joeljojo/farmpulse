# 0004 — Locate: nearest-area fallback only near Kenya

Status: **Accepted** (agent, FP-1.2, 2026-12-15). Code: `src/lib/advice/locate.ts`.

## Context

FP-1.2 says: point-in-polygon for county and sub-county, with a "nearest centroid fallback for points outside
polygons". The spec does not say what happens for a point that is not in Kenya at all. Read literally, Kampala
or London would get the nearest Kenyan sub-county, and the app would give farm advice for the wrong country.

Two kinds of point fall outside the polygons but belong in Kenya:

- **Rounding.** The browser rounds to 0.1° before sending (spec 2.3). That moves a point by at most 0.05° each
  way, about 7.9 km on the diagonal, so a farm on the coast, a lake shore or the border can land on a cell
  centre in the sea or just across the border.
- **The Ilemi Triangle.** The disputed area is not one of the 47 counties and is not drawn (FP-1.1), but people
  living there should still get advice.

## Decision

1. Look up the rounded point in the 290 sub-county polygons. A hit returns `match: "inside"`.
2. Otherwise, if the point is within **10 km** (`MAX_OUTSIDE_KM`) of any county polygon, or inside the Ilemi
   outline in `ken-areas.json` `fallbackRegions`, return the sub-county with the nearest label point, with
   `match: "nearest"`.
3. Otherwise return `null`: not in Kenya. The UI will say so (FP-1.4/1.5) instead of showing advice.

10 km covers the 7.9 km rounding shift with a margin. It is a location rule, not an advice threshold.

## Consequences

- Kampala, Moshi, Addis Ababa and London return `null` (unit tests).
- A cell just over the Uganda or Tanzania border within 10 km of Kenya gets the nearest Kenyan sub-county. Its
  weather is near enough to the Kenyan side that the advice still applies.
- Rounding can move a town centre into the next sub-county: Kisumu city lands in Kisumu East and Mombasa Old
  Town in Kisauni. The county stays right. This follows from the 0.1° privacy rounding and is accepted.
