// Spray (spec 2.6; ADR 0008 §7). Spraying windows are daylight hours from now to the end of day 2.
// Good: a window with wind < 15 km/h and no rain (< 1 mm) in the next 24 h. Caution: only windy (15–20 km/h) or
// showery windows, i.e. no rain in the next 6 h. Avoid: wind > 20 km/h or rain within 6 h in every window.
import { addDays } from "@/lib/advice/season";
import { rulesConfig } from "@/lib/advice/rules.config";
import type { WeatherHour } from "@/lib/schemas/weather";
import type { RuleResult } from "./types";

export type SprayReason = "spray.good" | "spray.windy" | "spray.showery" | "spray.avoid";
export type SprayWindow = "good" | "caution" | "avoid";

type Hour = Pick<WeatherHour, "time" | "windKmh" | "rainMm">;

/** Total rain over n hours from index i, or null if any hour is missing or past the forecast. */
function rainOver(hours: readonly Hour[], i: number, n: number): number | null {
  if (i + n > hours.length) return null;
  let total = 0;
  for (let k = i; k < i + n; k++) {
    const mm = hours[k].rainMm;
    if (mm === null) return null;
    total += mm;
  }
  return total;
}

/** How good one hour is to start spraying. */
export function sprayWindow(hours: readonly Hour[], i: number): SprayWindow {
  const c = rulesConfig.spray;
  const wind = hours[i].windKmh;
  if (wind === null) return "avoid";
  const dry = (mm: number | null) => mm !== null && mm < rulesConfig.dryDayMm;
  if (wind < c.calmBelowKmh && dry(rainOver(hours, i, c.noRainHours))) return "good";
  if (wind <= c.windyUpToKmh && dry(rainOver(hours, i, c.rainSoonHours))) return "caution";
  return "avoid";
}

export function sprayRule({ hours, now }: { hours: readonly Hour[]; now: string }): RuleResult<SprayReason> {
  const c = rulesConfig.spray;
  const today = now.slice(0, 10);
  const lastDay = addDays(today, c.days - 1);
  const thisHour = `${now.slice(0, 13)}:00`;

  const byDate = new Map<string, SprayWindow[]>();
  for (let d = 0; d < c.days; d++) byDate.set(addDays(today, d), []);
  let calmButShowery = false;

  hours.forEach((h, i) => {
    const date = h.time.slice(0, 10);
    const hour = Number(h.time.slice(11, 13));
    if (h.time < thisHour || date > lastDay || hour < c.fromHour || hour >= c.toHour) return;
    const w = sprayWindow(hours, i);
    byDate.get(date)?.push(w);
    if (w === "caution" && h.windKmh !== null && h.windKmh < c.calmBelowKmh) calmButShowery = true;
  });

  const datesWith = (w: SprayWindow) => [...byDate].filter(([, ws]) => ws.includes(w)).map(([date]) => date);
  const goodDates = datesWith("good");
  const avoidDates = [...byDate].filter(([, ws]) => !ws.some((w) => w !== "avoid")).map(([date]) => date);
  const values = { goodDates, cautionDates: datesWith("caution"), avoidDates };

  if (goodDates.length > 0) return { status: "good", reasonKey: "spray.good", values };
  if (values.cautionDates.length > 0) {
    return { status: "caution", reasonKey: calmButShowery ? "spray.showery" : "spray.windy", values };
  }
  return { status: "avoid", reasonKey: "spray.avoid", values };
}
