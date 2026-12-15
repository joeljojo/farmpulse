// English-only UI copy (ADR 0002). All user-facing text lives in messages/en.json.
import en from "../../messages/en.json";

export const strings = en;
export type Strings = typeof en;

/** Fill "{name}" placeholders in a UI string: fill(strings.search.county, { county: "Kiambu" }). */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
