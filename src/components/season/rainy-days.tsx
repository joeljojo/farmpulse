// "Rainy days per month: this year vs normal" (mockup): paired bars per month of the season, one unit (days). Each
// bar has its number, the legend names both, and the caption says which months were wetter or drier (spec 1.7).
import { MessageSquareQuote } from "lucide-react";
import { Panel } from "@/components/advice/panel";
import { TableView } from "@/components/charts/table-view";
import { rulesConfig } from "@/lib/advice/rules.config";
import type { MonthRainyDays } from "@/lib/season/outlook";
import { rainyDaysCaption } from "@/lib/season/caption";
import { fill, strings } from "@/lib/strings";

const t = strings.season.rainyDays;
const monthLong = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long" });
const monthShort = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" });
const at = (m: MonthRainyDays) => new Date(Date.UTC(m.year, m.month - 1, 1));

export function RainyDaysChart({ months }: { months: MonthRainyDays[] }) {
  const max = Math.max(1, ...months.map((m) => Math.max(m.observed ?? 0, m.normal))) * 1.15;
  const partial = months.find((m) => m.partial && m.observed !== null);
  const caption = [rainyDaysCaption(months), fill(t.caption, { mm: rulesConfig.dryDayMm })].filter(Boolean).join(" ");

  return (
    <Panel title={t.title} labelledBy="rainy-days-title">
      <div aria-hidden className="flex flex-col gap-4">
        {months.map((m) => (
          <div key={`${m.year}-${m.month}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3">
            <b className="text-sm">
              {monthShort.format(at(m))}
              {m.partial && m.observed !== null && "*"}
            </b>
            <div className="flex flex-col gap-1">
              {(
                [
                  [m.observed, "bg-rain"],
                  [m.normal, "bg-ink-3"],
                ] as const
              ).map(([v, color], i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="h-4 flex-1 overflow-hidden rounded-[3px] bg-chip">
                    <div className={`h-full ${color}`} style={{ width: `${((v ?? 0) / max) * 100}%` }} />
                  </div>
                  <span className="num w-12 text-right text-[11px] text-muted-foreground">{v ?? t.notYet}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[3px] bg-rain" aria-hidden />
          {t.thisYear}
        </span>
        <span className="flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[3px] bg-ink-3" aria-hidden />
          {t.normal}
        </span>
        {partial && <span>{fill(t.partial, { month: monthShort.format(at(partial)) })}</span>}
      </div>
      <p className="mt-3 flex items-start gap-2 rounded-lg bg-background px-3 py-2.5 text-[13px]" data-testid="rainy-days-caption">
        <MessageSquareQuote className="mt-0.5 size-[15px] shrink-0" aria-hidden />
        <span>{caption}</span>
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        {strings.chart.source}: {strings.season.source}
      </p>
      <div className="mt-2">
        <TableView
          title={t.title}
          columns={[
            { key: "month", label: t.columns.month },
            { key: "thisYear", label: t.columns.thisYear, numeric: true },
            { key: "normal", label: t.columns.normal, numeric: true },
          ]}
          rows={months.map((m) => ({
            month: `${monthLong.format(at(m))}${m.partial && m.observed !== null ? "*" : ""}`,
            thisYear: m.observed ?? t.notYet,
            normal: m.normal,
          }))}
        />
      </div>
    </Panel>
  );
}
