// Soil wetness (FP-3.4; spec 2.6; ADR 0001 D1). The forecast's 0–28 cm soil moisture (0–7 and 7–28 cm layers weighted
// 7 : 21) is compared with this cell's 1991–2020 terciles: below the lower tercile is Dry, above the upper is Wet,
// in between (limits included) is Moist.
import type { Normals } from "@/lib/schemas/normals";
import type { WeatherHour } from "@/lib/schemas/weather";
import type { SoilWetness } from "./rules/types";

export type SoilTerciles = Normals["soilMoisture0to28"];

export function soilWetness(value: number, t: Pick<SoilTerciles, "p33" | "p67">): SoilWetness {
  if (value < t.p33) return "dry";
  if (value > t.p67) return "wet";
  return "moist";
}

/**
 * Where a value sits on a gauge of three equal bands (Dry, Moist, Wet), from 0 to 1. Each band is stretched between
 * its limits, so the tercile limits fall at 1/3 and 2/3 and the needle agrees with the word.
 */
export function gaugePosition(value: number, t: SoilTerciles): number {
  const band = (lo: number, hi: number, i: number) => (i + (hi > lo ? (value - lo) / (hi - lo) : 0.5)) / 3;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  if (value < t.p33) return clamp(band(t.min, t.p33, 0));
  if (value > t.p67) return clamp(band(t.p67, t.max, 2));
  return clamp(band(t.p33, t.p67, 1));
}

/** Mean 0–28 cm soil moisture over the hours of a date, or null if none are known. */
export function dailySoilMoisture(hours: readonly Pick<WeatherHour, "time" | "soilMoisture0to28">[], date: string) {
  const values = hours
    .filter((h) => h.time.startsWith(date) && h.soilMoisture0to28 !== null)
    .map((h) => h.soilMoisture0to28 as number);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export type SoilReading = { date: string; value: number; state: SoilWetness; position: number };

/** The soil reading for each date (null where the forecast has no soil values). */
export function soilReadings(
  hours: readonly Pick<WeatherHour, "time" | "soilMoisture0to28">[],
  dates: readonly string[],
  t: SoilTerciles,
): (SoilReading | null)[] {
  return dates.map((date) => {
    const value = dailySoilMoisture(hours, date);
    return value === null ? null : { date, value, state: soilWetness(value, t), position: gaugePosition(value, t) };
  });
}
