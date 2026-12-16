// Plain-language captions for the 48-hour charts (spec 1.7: every chart says its message in words).
import { mmText } from "@/lib/advice/reason-text";
import { rulesConfig } from "@/lib/advice/rules.config";
import { dayName } from "@/lib/format/dates";
import { rainSummary, temperatureRange, type HourPoint, type RainStep } from "@/lib/forecast/forecast";
import { fill, strings } from "@/lib/strings";

const t = strings.forecast;

/** "around 14:00 tomorrow" */
export const atTime = (time: string, today: string) =>
  fill(t.at, { time: time.slice(11, 16), day: dayName(time.slice(0, 10), today) });

export function temperatureCaption(points: readonly HourPoint[], today: string): string {
  const range = temperatureRange(points);
  if (!range) return t.temp.captionNone;
  return fill(t.temp.caption, {
    max: Math.round(range.warmest.tempC),
    maxWhen: atTime(range.warmest.time, today),
    min: Math.round(range.coolest.tempC),
    minWhen: atTime(range.coolest.time, today),
  });
}

export function rain48Caption(steps: readonly RainStep[], today: string): string {
  const { totalMm, wettest } = rainSummary(steps);
  if (totalMm === null || totalMm < rulesConfig.dryDayMm || !wettest) return t.rain.captionDry;
  return fill(t.rain.caption, { total: mmText(totalMm), when: atTime(wettest.time, today) });
}
