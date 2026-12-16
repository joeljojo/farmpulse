// The next 48 hours as two charts (mockup): temperature as a line (°C, --temp) and rain as bars (mm per 2 hours,
// --rain). Two charts, two units, no dual axis (spec 1.7); each has a caption, its source and a table view.
import { Info, MessageSquareQuote } from "lucide-react";
import type { ReactNode } from "react";
import { Panel } from "@/components/advice/panel";
import { TableView, type TableColumn, type TableRow } from "@/components/charts/table-view";
import { mmText } from "@/lib/advice/reason-text";
import { fullDay } from "@/lib/format/dates";
import { rain48Caption, temperatureCaption } from "@/lib/forecast/captions";
import type { HourPoint, RainStep } from "@/lib/forecast/forecast";
import { strings } from "@/lib/strings";

const t = strings.forecast;
const hh = (time: string) => time.slice(11, 13);
const timeLabel = (time: string) => `${fullDay(time.slice(0, 10))}, ${time.slice(11, 16)}`;

function ChartBody({
  ticks,
  max,
  min,
  labels,
  children,
}: {
  ticks: number[];
  max: number;
  min: number;
  /** [position 0–1, text] */
  labels: [number, string][];
  children: ReactNode;
}) {
  const y = (v: number) => ((max - v) / (max - min)) * 100;
  return (
    <div aria-hidden className="pl-7">
      <div className="relative h-[170px]">
        {ticks.map((tick) => (
          <div key={tick} className="absolute inset-x-0 border-t border-border" style={{ top: `${y(tick)}%` }}>
            <span className="absolute -top-2 -left-7 w-5 text-right text-[10.5px] text-muted-foreground">{tick}</span>
          </div>
        ))}
        {children}
      </div>
      <div className="relative mt-2 h-4 text-[10.5px] text-muted-foreground">
        {labels.map(([at, text], i) => (
          <span key={i} className="absolute -translate-x-1/2" style={{ left: `${at * 100}%` }}>
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

function Footer({ caption, testId, title, columns, rows }: {
  caption: string;
  testId: string;
  title: string;
  columns: TableColumn[];
  rows: TableRow[];
}) {
  return (
    <>
      <p className="mt-3 flex items-start gap-2 rounded-lg bg-background px-3 py-2.5 text-[13px]" data-testid={testId}>
        <MessageSquareQuote className="mt-0.5 size-[15px] shrink-0" aria-hidden />
        <span>{caption}</span>
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        {strings.chart.source}: {t.source}
      </p>
      <div className="mt-2">
        <TableView title={title} columns={columns} rows={rows} />
      </div>
    </>
  );
}

export function TemperatureChart({ points, today }: { points: HourPoint[]; today: string }) {
  const known = points.map((p) => p.tempC).filter((v): v is number => v !== null);
  const lo = known.length ? Math.floor(Math.min(...known) / 10) * 10 : 0;
  const hi = known.length ? Math.max(lo + 10, Math.ceil(Math.max(...known) / 10) * 10) : 30;
  const ticks = Array.from({ length: (hi - lo) / 10 + 1 }, (_, i) => lo + i * 10);
  const n = Math.max(points.length - 1, 1);
  const x = (i: number) => (i / n) * 100;
  const yy = (v: number) => ((hi - v) / (hi - lo)) * 100;
  // Gaps (missing hours) break the line rather than join across them.
  const path = points
    .map((p, i) => (p.tempC === null ? null : `${i === 0 || points[i - 1].tempC === null ? "M" : "L"}${x(i)},${yy(p.tempC)}`))
    .filter(Boolean)
    .join(" ");
  const labels = points
    .map((p, i) => [i, p.time] as const)
    .filter(([, time]) => Number(hh(time)) % 6 === 0)
    .map(([i, time]): [number, string] => [i / n, hh(time)]);

  return (
    <Panel title={t.temp.title} aside={t.temp.unit} labelledBy="temp48-title">
      <ChartBody ticks={ticks} max={hi} min={lo} labels={labels}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={path} fill="none" stroke="var(--temp)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
      </ChartBody>
      <Footer
        caption={temperatureCaption(points, today)}
        testId="temp48-caption"
        title={t.temp.title}
        columns={[
          { key: "time", label: t.temp.columns.time },
          { key: "temp", label: t.temp.columns.temp, numeric: true },
        ]}
        rows={points.map((p) => ({ time: timeLabel(p.time), temp: p.tempC === null ? t.none : Math.round(p.tempC) }))}
      />
    </Panel>
  );
}

export function Rain48Chart({ steps, today }: { steps: RainStep[]; today: string }) {
  const top = Math.max(0, ...steps.map((s) => s.rainMm ?? 0));
  const max = Math.max(2, Math.ceil(top / 2) * 2);
  const ticks = [0, max / 2, max];
  const cols = { gridTemplateColumns: `repeat(${Math.max(steps.length, 1)}, minmax(0, 1fr))` };
  const labels = steps
    .map((s, i) => [i, s.time] as const)
    .filter(([, time]) => Number(hh(time)) % 4 === 0)
    .map(([i, time]): [number, string] => [(i + 0.5) / steps.length, hh(time)]);

  return (
    <Panel title={t.rain.title} aside={t.rain.unit} labelledBy="rain48-title">
      <ChartBody ticks={ticks} max={max} min={0} labels={labels}>
        <div className="absolute inset-0 grid items-end" style={cols}>
          {steps.map((s) => {
            const mm = s.rainMm ?? 0;
            return (
              <div key={s.time} className="flex h-full items-end justify-center">
                <div
                  className="w-[64%] rounded-t-[3px] bg-rain"
                  style={{ height: mm > 0 ? `max(2px, ${(Math.min(mm, max) / max) * 100}%)` : 0 }}
                />
              </div>
            );
          })}
        </div>
      </ChartBody>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Info className="size-[13px] shrink-0" aria-hidden />
        {t.rain.note}
      </p>
      <Footer
        caption={rain48Caption(steps, today)}
        testId="rain48-caption"
        title={t.rain.title}
        columns={[
          { key: "time", label: t.rain.columns.time },
          { key: "rain", label: t.rain.columns.rain, numeric: true },
        ]}
        rows={steps.map((s) => ({ time: timeLabel(s.time), rain: s.rainMm === null ? t.none : mmText(s.rainMm) }))}
      />
    </Panel>
  );
}

