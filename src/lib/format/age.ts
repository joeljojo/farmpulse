// "5 hours ago" for the weather freshness line and stale banner (FP-2.5). English only (ADR 0002).
import { fill, strings } from "@/lib/strings";

const t = strings.weather.age;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatAge(ageMs: number): string {
  if (ageMs < MINUTE) return t.justNow;
  if (ageMs < HOUR) {
    const n = Math.floor(ageMs / MINUTE);
    return n === 1 ? t.minute : fill(t.minutes, { n });
  }
  if (ageMs < DAY) {
    const n = Math.floor(ageMs / HOUR);
    return n === 1 ? t.hour : fill(t.hours, { n });
  }
  const n = Math.floor(ageMs / DAY);
  return n === 1 ? t.day : fill(t.days, { n });
}
