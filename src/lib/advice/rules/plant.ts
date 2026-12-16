// Plant (spec 2.6; ADR 0008 §5).
// Avoid: season not started, or a 10+ day dry spell forecast. Caution: this season's rain is not known, heavy rain
// (≥ 15 mm in a day) within 3 days, a 5–9 day dry gap, or Dry soil. Good: season started, soil Moist/Wet, no 10+ day
// dry spell.
import { rulesConfig, type SeasonKey } from "@/lib/advice/rules.config";
import { longestDrySpell, type RainDay } from "@/lib/advice/season";
import type { RuleResult, SoilWetness } from "./types";

export type PlantInput = {
  /** The season today falls in, or null between seasons; the next season is named for the reason text. */
  season: { key: SeasonKey; onsetDate: string | null; onsetKnown: boolean } | null;
  nextSeason: SeasonKey;
  /** Today's soil wetness, or null while it is not known. */
  soil: SoilWetness | null;
  /** Today and the following days of the forecast (16 in all). */
  forecast: readonly RainDay[];
};

export type PlantReason =
  | "plant.outOfSeason"
  | "plant.notStarted"
  | "plant.seasonUnknown"
  | "plant.drySpell"
  | "plant.heavyRain"
  | "plant.dryGap"
  | "plant.soilDry"
  | "plant.soilUnknown"
  | "plant.good";

export function plantRule({ season, nextSeason, soil, forecast }: PlantInput): RuleResult<PlantReason> {
  const c = rulesConfig.plant;
  if (!season) return { status: "avoid", reasonKey: "plant.outOfSeason", values: { season: nextSeason } };
  if (season.onsetKnown && !season.onsetDate) return { status: "avoid", reasonKey: "plant.notStarted", values: { season: season.key } };

  const days = forecast.slice(0, c.forecastDays);
  const drySpell = longestDrySpell(days);
  if (drySpell >= c.drySpellDays) return { status: "avoid", reasonKey: "plant.drySpell", values: { days: drySpell } };
  if (!season.onsetKnown) return { status: "caution", reasonKey: "plant.seasonUnknown", values: { season: season.key } };

  const heavy = days
    .slice(0, c.heavyRainWithinDays + 1)
    .find((d) => d.rainMm !== null && d.rainMm >= c.heavyRainDayMm);
  if (heavy) return { status: "caution", reasonKey: "plant.heavyRain", values: { date: heavy.date, mm: heavy.rainMm ?? 0 } };

  if (drySpell >= c.dryGapDays) return { status: "caution", reasonKey: "plant.dryGap", values: { days: drySpell } };
  if (soil === "dry") return { status: "caution", reasonKey: "plant.soilDry", values: {} };
  if (soil === null) return { status: "caution", reasonKey: "plant.soilUnknown", values: {} };
  return { status: "good", reasonKey: "plant.good", values: { soil, onsetDate: season.onsetDate ?? "" } };
}
