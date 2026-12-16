// Harvest & dry (spec 2.6; ADR 0008 §3), over the next 5 days.
// Good: 3+ dry days (< 1 mm) in a row. Caution: 2 dry days in a row. Avoid: otherwise (rain on most days).
import { rulesConfig } from "@/lib/advice/rules.config";
import { isDryDay, isRainyDay, longestDrySpell, type RainDay } from "@/lib/advice/season";
import type { RuleResult } from "./types";

export type HarvestReason = "harvest.good" | "harvest.twoDry" | "harvest.wet";

export function harvestRule({ forecast }: { forecast: readonly RainDay[] }): RuleResult<HarvestReason> {
  const c = rulesConfig.harvest;
  const days = forecast.slice(0, c.days);
  const run = longestDrySpell(days);
  const values = {
    days: days.length,
    dryDays: days.filter((d) => isDryDay(d.rainMm)).length,
    rainyDays: days.filter((d) => isRainyDay(d.rainMm)).length,
    longestDryRun: run,
  };
  if (run >= c.goodDryRun) return { status: "good", reasonKey: "harvest.good", values };
  if (run >= c.cautionDryRun) return { status: "caution", reasonKey: "harvest.twoDry", values };
  return { status: "avoid", reasonKey: "harvest.wet", values };
}
