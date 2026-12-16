// Turns a rule's { reasonKey, values } into the sentence a card shows (spec 2.6: "each card explains which value
// triggered it"). Templates live in messages/en.json under advice.reasons and advice.warnings.
import type { SeasonKey } from "@/lib/advice/rules.config";
import type { RuleResult, SoilWetness } from "@/lib/advice/rules/types";
import type { Warning } from "@/lib/advice/rules/warnings";
import { capitalise, dayList, when } from "@/lib/format/dates";
import { fill, strings } from "@/lib/strings";

/** Millimetres for text: one decimal under 10 mm ("0.2", "9.8"), whole numbers above ("24"). */
export const mmText = (n: number) => (n > 0 && n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n)));

const templates = strings.advice.reasons as unknown as Record<string, Record<string, string>>;
const num = (v: unknown) => (typeof v === "number" ? v : 0);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

export function reasonText(result: RuleResult, today: string): string {
  const [job, reason] = result.reasonKey.split(".");
  const template = templates[job]?.[reason];
  if (!template) throw new Error(`No text for ${result.reasonKey}`);
  const v = result.values;
  const season = strings.advice.seasons[(str(v.season) || "long") as SeasonKey];

  const values: Record<string, string | number> = {
    season,
    days: typeof v.days === "number" ? v.days : "",
    mm: mmText(num(v.mm)),
    day: v.date ? when(str(v.date), str(v.date), today) : "",
    soil: v.soil ? strings.soil[str(v.soil) as SoilWetness].toLowerCase() : "",
    rain: mmText(num(v.rainMm)),
    use: mmText(num(v.useMm)),
    gap: mmText(num(v.gapMm)),
    run: num(v.longestDryRun),
    rainy: num(v.rainyDays),
  };
  if (result.reasonKey === "spray.good") values.days = dayList(list(v.goodDates), today);

  let text = capitalise(fill(template, values));
  if (result.reasonKey === "spray.good" && list(v.avoidDates).length > 0) {
    text += ` ${fill(templates.spray.avoidDays, { days: dayList(list(v.avoidDates), today) })}`;
  }
  return text;
}

export function warningText(w: Warning, today: string): { title: string; advice: string } {
  const t = (strings.advice.warnings as unknown as Record<string, { title: string; advice: string }>)[w.key];
  const v = w.values;
  const title = fill(t.title, {
    when: when(w.from, w.to, today),
    mm: mmText(num(v.mm)),
    days: num(v.days),
    maxC: num(v.maxC),
    minC: num(v.minC),
    gustKmh: num(v.gustKmh),
  });
  return { title: capitalise(title), advice: t.advice };
}
