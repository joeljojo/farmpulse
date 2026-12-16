// Plain-language dates for advice text. Dates are "YYYY-MM-DD" local to Africa/Nairobi; formatting uses UTC so the
// calendar day never shifts. Words come from messages/en.json.
import { addDays, daysBetween } from "@/lib/advice/season";
import { fill, strings } from "@/lib/strings";

const at = (date: string) => new Date(`${date}T00:00:00Z`);
const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });

const weekdayLong = fmt({ weekday: "long" });
const weekdayShort = fmt({ weekday: "short" });
const dayMonth = fmt({ day: "numeric", month: "short" });
const dayMonthLong = fmt({ day: "numeric", month: "long" });

/** "Thursday" */
export const weekday = (date: string) => weekdayLong.format(at(date));
/** "Thu" */
export const weekdayAbbr = (date: string) => weekdayShort.format(at(date));
/** "14 Dec" */
export const shortDate = (date: string) => dayMonth.format(at(date));
/** "5 October" */
export const longDate = (date: string) => dayMonthLong.format(at(date));
/** "Monday 14 Dec" */
export const fullDay = (date: string) => `${weekday(date)} ${shortDate(date)}`;
/** "Mon 14" */
export const weekdayAndDay = (date: string) => `${weekdayAbbr(date)} ${Number(date.slice(8, 10))}`;

/** "today", "tomorrow", "Thursday" within the week, otherwise "Sat 26 Dec". */
export function dayName(date: string, today: string): string {
  const d = daysBetween(today, date);
  if (d === 0) return strings.dates.today;
  if (d === 1) return strings.dates.tomorrow;
  if (d > 1 && d < 7) return weekday(date);
  return `${weekdayAbbr(date)} ${shortDate(date)}`;
}

/** A day or a run of days for a sentence: "today", "on Thursday", "Thursday and Friday", "Sat 26 Dec to Mon 28 Dec". */
export function when(from: string, to: string, today: string): string {
  const a = dayName(from, today);
  if (from === to) return daysBetween(today, from) <= 1 ? a : fill(strings.dates.on, { day: a });
  const b = dayName(to, today);
  return fill(addDays(from, 1) === to ? strings.dates.pair : strings.dates.range, { a, b });
}

/** "today", "today and Thursday", "today, Wednesday and Thursday". */
export function dayList(dates: readonly string[], today: string): string {
  const names = dates.map((d) => dayName(d, today));
  if (names.length <= 1) return names[0] ?? "";
  return fill(strings.dates.list, { items: names.slice(0, -1).join(", "), last: names[names.length - 1] });
}

/** Capitalise the first letter, for a sentence that starts with a day word. */
export const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
