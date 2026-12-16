// Calendar months as "YYYY-MM" strings: WFP prices are monthly. Browser-safe.
import { nairobiNow } from "@/lib/advice/advice";

const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const fromIndex = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

/** The Nairobi month of an instant. */
export const monthOf = (now: Date) => nairobiNow(now).slice(0, 7);
export const addMonths = (month: string, n: number) => fromIndex(index(month) + n);
/** Whole months from a to b (positive when b is later). */
export const monthsBetween = (a: string, b: string) => index(b) - index(a);

const at = (month: string) => new Date(`${month}-15T00:00:00Z`);
const long = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long" });
// en-US: "Sep", not en-GB's "Sept".
const short = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" });

/** "August", or "August 2025" when it is not in `sameYearAs`'s year. */
export function monthName(month: string, sameYearAs?: string): string {
  const name = long.format(at(month));
  return sameYearAs && sameYearAs.slice(0, 4) === month.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`;
}
/** "Aug" */
export const monthAbbr = (month: string) => short.format(at(month));
