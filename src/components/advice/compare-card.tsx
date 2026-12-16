// "Next 7 days vs last 7 days" (mockup .cmp2). Changes are words with an arrow; no colour says "better", because more
// rain or heat is not better in itself (spec 1.7, direction-aware).
import type { Advice, Change, WeekStats } from "@/lib/advice/advice";
import { mmText } from "@/lib/advice/reason-text";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const t = strings.advice.compare;
const ROWS: (keyof WeekStats)[] = ["rainMm", "rainyDays", "maxC", "minC"];
const ARROW: Record<Change, string> = { up: "▲", down: "▼", same: "●" };

function value(key: keyof WeekStats, v: number | null): string {
  if (v === null) return "–";
  if (key === "rainMm") return fill(t.mm, { v: mmText(v) });
  if (key === "rainyDays") return String(v);
  return fill(t.deg, { v });
}

export function CompareCard({ advice }: { advice: Advice }) {
  const { last, next, changes } = advice.compare;
  return (
    <Panel title={t.title} labelledBy="compare-title">
      <table className="w-full border-collapse text-[13px]" data-testid="compare-table">
        <thead>
          <tr className="border-b border-border text-left text-[11.5px] text-muted-foreground">
            <td className="px-2 py-1.5" />
            <th scope="col" className="px-2 py-1.5 font-semibold">
              {t.last}
            </th>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              {t.next}
            </th>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              {t.change}
            </th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((key) => {
            const c = changes[key];
            return (
              <tr key={key} className="border-b border-border">
                <th scope="row" className="px-2 py-2.5 text-left font-bold">
                  {t.rows[key]}
                </th>
                <td className="num px-2 py-2.5">{value(key, last[key])}</td>
                <td className="num px-2 py-2.5 font-bold">{value(key, next[key])}</td>
                <td className="px-2 py-2.5">
                  <span className={cn("text-xs font-semibold", c === "same" ? "text-muted-foreground" : "text-info")}>
                    <span aria-hidden>{ARROW[c]} </span>
                    {t.changes[key][c]}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
