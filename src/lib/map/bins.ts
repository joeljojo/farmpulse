// Colour steps of the county rain map (mockup legend): six steps of --ramp-1..6, with limits in mm per period.
// The 7-day limits are the mockup's; the 16-day limits are about twice as wide (ADR 0010 §7).
import type { Period } from "@/lib/map/area-map-types";

export const RAIN_STEPS: Record<Period, readonly number[]> = {
  7: [5, 12, 20, 28, 36],
  16: [10, 25, 40, 55, 70],
};

/** 0–5: the ramp step for a total. Unknown totals have none. */
export function stepOf(mm: number | null, period: Period): number | null {
  if (mm === null) return null;
  const limits = RAIN_STEPS[period];
  const i = limits.findIndex((limit) => mm < limit);
  return i === -1 ? limits.length : i;
}

/** "< 5", "5–12", …, "36+" */
export function stepLabels(period: Period): string[] {
  const l = RAIN_STEPS[period];
  return [`< ${l[0]}`, ...l.slice(1).map((v, i) => `${l[i]}–${v}`), `${l[l.length - 1]}+`];
}

/** Ramp steps 5 and 6 are dark: their text is white. */
export const isDarkStep = (step: number) => step >= 4;
