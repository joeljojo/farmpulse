// "Is this season wetter or drier than normal?" (mockup): rain added up since the season start, against the middle
// half of 1991–2020 (band, p25–p75) and the typical year (dashed, p50). One unit (mm), one axis; the band and lines are
// named in the legend and on the chart, and the caption says the answer in words (spec 1.7).
import { MessageSquareQuote } from "lucide-react";
import { Panel } from "@/components/advice/panel";
import { TableView } from "@/components/charts/table-view";
import { mmText } from "@/lib/advice/reason-text";
import { addDays } from "@/lib/advice/season";
import { longDate, shortDate } from "@/lib/format/dates";
import { seasonCaption } from "@/lib/season/caption";
import type { SeasonOutlook } from "@/lib/season/outlook";
import { fill, strings } from "@/lib/strings";

const t = strings.season;
const LABEL_EVERY_DAYS = 14;
const TABLE_EVERY_DAYS = 7;

export function CumulativeChart({ outlook: o }: { outlook: SeasonOutlook }) {
  const band = o.band;
  const n = o.season.lengthDays;
  const caption = seasonCaption(o);
  const seasonName = strings.advice.seasons[o.season.key];
  const title = o.phase === "in" ? t.chart.title : fill(t.chart.titleNext, { season: seasonName });

  const top = Math.max(band ? band.p75[band.p75.length - 1] : 0, o.observed.at(-1) ?? 0, 100);
  const max = Math.ceil((top * 1.1) / 100) * 100;
  const ticks = [0, max / 2, max];
  const x = (i: number) => (i / (n - 1)) * 100;
  const y = (mm: number) => ((max - mm) / max) * 100;
  const line = (xs: readonly number[]) => xs.map((v, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(v)}`).join(" ");
  const area = band
    ? `${line(band.p75)} ${band.p25
        .map((v, i) => [i, v] as const)
        .reverse()
        .map(([i, v]) => `L${x(i)},${y(v)}`)
        .join(" ")} Z`
    : "";
  const last = o.observed.length - 1;
  const normalEnd = band ? band.p50[band.p50.length - 1] : null;

  const labels = Array.from({ length: Math.ceil(n / LABEL_EVERY_DAYS) }, (_, k) => k * LABEL_EVERY_DAYS);
  const tableDays = [
    ...new Set([...Array.from({ length: Math.ceil(n / TABLE_EVERY_DAYS) }, (_, k) => k * TABLE_EVERY_DAYS), n - 1, ...(last >= 0 ? [last] : [])]),
  ].sort((a, b) => a - b);

  return (
    <Panel title={title} aside={fill(t.chart.unit, { start: longDate(o.season.start) })} labelledBy="cumulative-title">
      <div aria-hidden className="pl-8">
        <div className="relative h-[200px] md:h-[220px]">
          {ticks.map((tick) => (
            <div key={tick} className="absolute inset-x-0 border-t border-border" style={{ top: `${y(tick)}%` }}>
              <span className="absolute -top-2 -left-8 w-6 text-right text-[10.5px] text-muted-foreground">{tick}</span>
            </div>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {band && (
              <>
                <path d={area} fill="var(--ink-3)" fillOpacity={0.45} />
                <path
                  d={line(band.p50)}
                  fill="none"
                  stroke="var(--muted-foreground)"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
            {last >= 0 && (
              <path
                d={line(o.observed)}
                fill="none"
                stroke="var(--rain)"
                strokeWidth={2.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                data-testid="season-line"
              />
            )}
          </svg>
          {normalEnd !== null && (
            <span
              className="absolute right-0 -translate-y-full pb-0.5 text-[11px] text-muted-foreground"
              style={{ top: `${y(normalEnd)}%` }}
            >
              {fill(t.chart.normalLabel, { mm: mmText(normalEnd) })}
            </span>
          )}
          {last >= 0 && (
            <>
              <span
                className="absolute size-2.5 -translate-1/2 rounded-full border-2 border-card bg-rain"
                style={{ left: `${x(last)}%`, top: `${y(o.observed[last])}%` }}
              />
              <span
                className="absolute -translate-y-[calc(100%+6px)] text-[11.5px] font-semibold whitespace-nowrap"
                style={
                  x(last) > 60
                    ? { right: `${100 - x(last) + 1.5}%`, top: `${y(o.observed[last])}%` }
                    : { left: `${x(last) + 1.5}%`, top: `${y(o.observed[last])}%` }
                }
              >
                {fill(t.chart.thisSeasonLabel, { mm: mmText(o.observed[last]) })}
              </span>
            </>
          )}
        </div>
        <div className="relative mt-2 h-4 text-[10.5px] text-muted-foreground">
          {labels.map((i) => (
            <span
              key={i}
              className="absolute -translate-x-1/2 whitespace-nowrap max-[820px]:[&:nth-child(even)]:hidden"
              style={{ left: `${x(i)}%` }}
            >
              {shortDate(addDays(o.season.start, i))}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
        {last >= 0 && (
          <span className="flex items-center gap-1.5">
            <i className="inline-block size-2.5 rounded-[3px] bg-rain" aria-hidden />
            {t.chart.thisSeason}
          </span>
        )}
        {band && (
          <>
            <span className="flex items-center gap-1.5">
              <i className="inline-block size-2.5 rounded-[3px] bg-ink-3" aria-hidden />
              {t.chart.band}
            </span>
            <span>{t.chart.median}</span>
          </>
        )}
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-background px-3 py-2.5 text-[13px]" data-testid="season-caption">
        <MessageSquareQuote className="mt-0.5 size-[15px] shrink-0" aria-hidden />
        <span>
          <b>{t.chart.plain}</b> {caption}
        </span>
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        {strings.chart.source}: {t.source}
      </p>
      <div className="mt-2">
        <TableView
          title={title}
          columns={[
            { key: "date", label: t.chart.columns.date },
            ...(last >= 0 ? [{ key: "observed", label: t.chart.columns.observed, numeric: true }] : []),
            ...(band
              ? [
                  { key: "p25", label: t.chart.columns.p25, numeric: true },
                  { key: "p50", label: t.chart.columns.p50, numeric: true },
                  { key: "p75", label: t.chart.columns.p75, numeric: true },
                ]
              : []),
          ]}
          rows={tableDays.map((i) => ({
            date: longDate(addDays(o.season.start, i)),
            observed: i <= last ? mmText(o.observed[i]) : "",
            p25: band ? mmText(band.p25[i]) : "",
            p50: band ? mmText(band.p50[i]) : "",
            p75: band ? mmText(band.p75[i]) : "",
          }))}
        />
      </div>
    </Panel>
  );
}
