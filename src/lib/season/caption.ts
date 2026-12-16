// The season page's plain-language caption (FP-4.2, spec 1.7): below / normal / above the 1991–2020 middle half,
// then what the next 7 days add. Between seasons, what the next season usually brings.
import { mmText } from "@/lib/advice/reason-text";
import { rulesConfig } from "@/lib/advice/rules.config";
import { longDate } from "@/lib/format/dates";
import type { MonthRainyDays, SeasonOutlook } from "@/lib/season/outlook";
import { fill, strings } from "@/lib/strings";

const t = strings.season;
const monthName = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long" });

/** "early October", "mid-November", "late December". */
export function partOfMonth(date: string): string {
  const day = Number(date.slice(8, 10));
  const month = monthName.format(new Date(`${date}T00:00:00Z`));
  return fill(day <= 10 ? t.when.early : day <= 20 ? t.when.mid : t.when.late, { month });
}

const whole = (n: number) => String(Math.round(n));

/** The caption, starting lower-case after "In plain words:". */
export function seasonCaption(o: SeasonOutlook): string {
  const seasonName = strings.advice.seasons[o.season.key];
  if (o.phase === "between") {
    const total = o.rainSoFar.normal;
    if (!total) return t.caption.pending;
    const range = { p25: whole(total.p25), p75: whole(total.p75) };
    return o.onset.usual
      ? fill(t.caption.between, { season: seasonName, from: longDate(o.onset.usual.from), to: longDate(o.onset.usual.to), ...range })
      : fill(t.caption.betweenNoOnset, { season: seasonName, ...range });
  }

  if (!o.known || o.rainSoFar.mm === null) return t.caption.unknown;
  const { normal, status } = o.rainSoFar;
  if (!normal || !status) return t.caption.pending;
  const first = fill(t.caption[status], {
    when: partOfMonth(o.today),
    mm: whole(o.rainSoFar.mm),
    p25: whole(normal.p25),
    p75: whole(normal.p75),
  });
  if (o.next7Mm === null) return first;
  const next =
    o.next7Mm >= rulesConfig.dryDayMm ? fill(t.caption.next7, { mm: mmText(o.next7Mm) }) : t.caption.next7Dry;
  return `${first} ${next}`;
}

/** Rainy days more than 1 apart from the normal count as more or fewer. */
const SAME_WITHIN = 1;
const at = (m: MonthRainyDays) => new Date(Date.UTC(m.year, m.month - 1, 1));
const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : fill(strings.dates.list, { items: names.slice(0, -1).join(", "), last: names.at(-1)! });

/** "More rainy days than normal in October and November. Fewer rainy days than normal in December." */
export function rainyDaysCaption(months: readonly MonthRainyDays[]): string {
  const groups = { more: [] as string[], fewer: [] as string[], same: [] as string[] };
  for (const m of months) {
    if (m.observed === null) continue;
    const d = m.observed - m.normal;
    groups[d > SAME_WITHIN ? "more" : d < -SAME_WITHIN ? "fewer" : "same"].push(monthName.format(at(m)));
  }
  return (["more", "fewer", "same"] as const)
    .filter((k) => groups[k].length)
    .map((k) => fill(t.rainyDays[k], { months: list(groups[k]) }))
    .join(" ");
}
