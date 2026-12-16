// Irrigate (spec 2.6; ADR 0008 §1, §6).
// Crop water use (7 days) = Σ ET₀ × Kc. Useful rain = Σ 0.8 × rain on days with ≥ 2 mm. Gap = max(0, use − rain).
// Good: rain covers the use ("Not needed"). Caution: it covers 50–99 % ("Top up X mm"). Avoid: < 50 % ("Irrigate X mm").
import { rulesConfig } from "@/lib/advice/rules.config";
import type { WeatherDay } from "@/lib/schemas/weather";
import { round1, type RuleResult } from "./types";

export type IrrigateReason = "irrigate.notNeeded" | "irrigate.topUp" | "irrigate.irrigate";

export type WaterBalance = { useMm: number; usefulRainMm: number; gapMm: number; rainMm: number };

/** Crop water use and useful rain over the given days. Days with a missing ET₀ or rain value add nothing. */
export function waterBalance(days: readonly Pick<WeatherDay, "et0Mm" | "rainMm">[], kc: number): WaterBalance {
  const c = rulesConfig.irrigate;
  let use = 0;
  let useful = 0;
  let rain = 0;
  for (const d of days) {
    if (d.et0Mm !== null) use += d.et0Mm * kc;
    if (d.rainMm !== null) {
      rain += d.rainMm;
      if (d.rainMm >= c.usefulRainMinMm) useful += c.usefulRainFactor * d.rainMm;
    }
  }
  return { useMm: round1(use), usefulRainMm: round1(useful), gapMm: round1(Math.max(0, use - useful)), rainMm: round1(rain) };
}

export function irrigateRule({
  forecast,
  kc,
}: {
  /** Today and the following days of the forecast; the first 7 are used. */
  forecast: readonly Pick<WeatherDay, "et0Mm" | "rainMm">[];
  kc: number;
}): RuleResult<IrrigateReason> {
  const c = rulesConfig.irrigate;
  const b = waterBalance(forecast.slice(0, c.days), kc);
  const values = { useMm: b.useMm, rainMm: b.usefulRainMm, gapMm: b.gapMm };
  // Decided on the rounded sums, so the numbers in the text always agree with the status.
  if (b.usefulRainMm >= b.useMm) return { status: "good", reasonKey: "irrigate.notNeeded", values };
  if (b.usefulRainMm >= c.topUpShare * b.useMm) return { status: "caution", reasonKey: "irrigate.topUp", values };
  return { status: "avoid", reasonKey: "irrigate.irrigate", values };
}
