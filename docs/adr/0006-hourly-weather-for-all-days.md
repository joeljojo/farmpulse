# 0006 — The weather cache keeps every hour, not 48 hours

Status: **Accepted** by the owner on 2026-12-16 (FP-2.2).

## Context

Spec 2.7 describes `weatherCells/{lat_lon}` as "current, 7 past + 16 future days, 48 h hourly". The advice rules in
spec 2.6 need more hours than that:

- **Spray:** a day in the next 3 days with wind below 15 km/h and no rain for the following 24 h, which needs hourly
  wind and rain for about 96 hours. "Rain within 6 h on all days" is also an hourly check.
- **Fungal disease risk:** relative humidity at least 85 % for at least 10 hours a day, with 15–25 °C, on 3 days.
  This needs hourly humidity and temperature for several days.

With 48 hours cached, these rules could not be computed as written.

## Decision

The `WeatherBundle` cached per cell keeps **every hour Open-Meteo returns**: the 7 past days and the 16 forecast days,
552 hours. This makes each document about 60 KB. A cell is still one read and one write, far below Firestore's 1 MiB
document limit, so the free-tier estimate in spec 2.7 is unchanged.

## Consequences

- The rules in spec 2.6 stay as written.
- Hourly values may be `null` at the end of the forecast (ADR 0001 §5), and the rules must handle that.
