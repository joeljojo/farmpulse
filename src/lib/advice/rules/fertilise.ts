// Fertilise, shown in text (spec 2.6; ADR 0008 §8), over the next 48 hours.
// Avoid: heavy rain (≥ 20 mm). Good: Moist soil and no rain (< 1 mm). Caution: light rain expected, or soil not Moist.
import { rulesConfig } from "@/lib/advice/rules.config";
import type { WeatherHour } from "@/lib/schemas/weather";
import { round1, type RuleResult, type SoilWetness } from "./types";

export type FertiliseReason =
  | "fertilise.heavyRain"
  | "fertilise.lightRain"
  | "fertilise.soilDry"
  | "fertilise.soilWet"
  | "fertilise.soilUnknown"
  | "fertilise.good";

export function fertiliseRule({
  hours,
  now,
  soil,
}: {
  hours: readonly Pick<WeatherHour, "time" | "rainMm">[];
  now: string;
  soil: SoilWetness | null;
}): RuleResult<FertiliseReason> {
  const c = rulesConfig.fertilise;
  const thisHour = `${now.slice(0, 13)}:00`;
  const start = hours.findIndex((h) => h.time >= thisHour);
  const next = start < 0 ? [] : hours.slice(start, start + c.hours);
  const rainMm = round1(next.reduce((sum, h) => sum + (h.rainMm ?? 0), 0));
  const values = { rainMm };

  if (rainMm >= c.heavyRainMm) return { status: "avoid", reasonKey: "fertilise.heavyRain", values };
  if (rainMm >= rulesConfig.dryDayMm) return { status: "caution", reasonKey: "fertilise.lightRain", values };
  if (soil === "moist") return { status: "good", reasonKey: "fertilise.good", values };
  const reasonKey = soil === "dry" ? "fertilise.soilDry" : soil === "wet" ? "fertilise.soilWet" : "fertilise.soilUnknown";
  return { status: "caution", reasonKey, values };
}
