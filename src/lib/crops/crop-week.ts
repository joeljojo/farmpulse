// The crops page (FP-4.4; ADR 0010 §2): for each crop, this week's status from the Irrigate rule at the chosen stage,
// raised from Good to Caution when a heavy-rain or fungal-disease warning applies this week. The water numbers are the
// Irrigate rule's own (waterBalance over the same 7 days), so they always match the advice page.
import { nairobiNow } from "@/lib/advice/advice";
import { CROP_KEYS, kcFor, type CropKey, type StageKey } from "@/lib/advice/crops";
import { rulesConfig, type WarningKey } from "@/lib/advice/rules.config";
import { irrigateRule, waterBalance, type WaterBalance } from "@/lib/advice/rules/irrigate";
import type { RuleResult, Status } from "@/lib/advice/rules/types";
import { warningsFor, type Warning } from "@/lib/advice/rules/warnings";
import { currentSeason } from "@/lib/advice/season";
import type { WeatherBundle } from "@/lib/schemas/weather";

/** Warnings that make a good water week a cautious one for a crop (ADR 0010 §2). */
export const RAISING_WARNINGS: readonly WarningKey[] = ["heavyRain", "fungal"];

export type CropRow = {
  crop: Exclude<CropKey, "any">;
  kc: number;
  balance: WaterBalance;
  irrigate: RuleResult;
  status: Status;
  /** The warning that raised a Good to Caution, if any. */
  raisedBy: Warning | null;
};

export type CropWeek = { today: string; stage: StageKey; warnings: Warning[]; crops: CropRow[] };

export class CropsTodayMissingError extends Error {
  constructor(today: string) {
    super(`The forecast has no day ${today}`);
    this.name = "CropsTodayMissingError";
  }
}

export function buildCropWeek({ bundle, now, stage }: { bundle: WeatherBundle; now: Date; stage: StageKey }): CropWeek {
  const nowLocal = nairobiNow(now);
  const today = nowLocal.slice(0, 10);
  const t = bundle.daily.findIndex((d) => d.date === today);
  if (t < 0) throw new CropsTodayMissingError(today);
  const forecast = bundle.daily.slice(t);
  const warnings = warningsFor({ forecast, hours: bundle.hourly, inSeason: currentSeason(today) !== null });
  // Warnings come sorted by severity, so heavy rain names itself before fungal disease.
  const raising = warnings.find((w) => RAISING_WARNINGS.includes(w.key)) ?? null;

  const crops = CROP_KEYS.filter((c): c is Exclude<CropKey, "any"> => c !== "any").map((crop): CropRow => {
    const kc = kcFor(crop, stage);
    const irrigate = irrigateRule({ forecast, kc });
    const raised = irrigate.status === "good" && raising !== null;
    return {
      crop,
      kc,
      balance: waterBalance(forecast.slice(0, rulesConfig.irrigate.days), kc),
      irrigate,
      status: raised ? "caution" : irrigate.status,
      raisedBy: raised ? raising : null,
    };
  });
  return { today, stage, warnings, crops };
}
