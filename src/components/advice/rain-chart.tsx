// "Rain in the next 16 days" (mockup): weather icons over daily rain bars. One unit (mm), one axis; heavy days
// (≥ 15 mm, the heavy-rain threshold) in the darker blue, with words in the legend (spec 1.7). Plain HTML, so the icons
// line up with the bars at every width; the table view carries the same numbers, with the chance of rain.
import { MessageSquareQuote } from "lucide-react";
import { TableView } from "@/components/charts/table-view";
import type { Advice } from "@/lib/advice/advice";
import { mmText } from "@/lib/advice/reason-text";
import { rulesConfig } from "@/lib/advice/rules.config";
import { dayName, fullDay, weekdayAbbr } from "@/lib/format/dates";
import { WeatherIcon } from "@/components/weather/weather-icon";
import { weatherLabel } from "@/lib/format/weather-code";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const t = strings.advice.rain;
const HEAVY_MM = rulesConfig.plant.heavyRainDayMm;

export function rainCaption(advice: Advice): string {
  const { totalMm, normalMm, days } = advice.rain;
  const total = mmText(totalMm);
  const first =
    normalMm === null ? fill(t.caption, { total }) : fill(t.captionNormal, { total, normal: mmText(normalMm) });
  const wettest = days.reduce((a, b) => ((b.rainMm ?? 0) > (a.rainMm ?? 0) ? b : a), days[0]);
  const second =
    (wettest.rainMm ?? 0) >= rulesConfig.dryDayMm
      ? fill(t.captionWettest, { day: dayName(wettest.date, advice.today), mm: mmText(wettest.rainMm ?? 0) })
      : t.captionDry;
  return `${first} ${second}`;
}

export function RainChart({ advice }: { advice: Advice }) {
  const days = advice.rain.days;
  const top = Math.max(...days.map((d) => d.rainMm ?? 0));
  const max = Math.max(10, Math.ceil(top / 10) * 10);
  const ticks = [max, max / 2, 0];
  const cols = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <Panel title={t.title} aside={t.unit} labelledBy="rain-title">
      <div aria-hidden className="pl-8 md:pl-9">
        <div className="mb-0.5 grid text-center text-muted-foreground" style={cols}>
          {days.map((d) => (
            <div key={d.date} className="flex flex-col items-center gap-0.5">
              <WeatherIcon code={d.weatherCode} className="size-4 md:size-[18px]" />
              <span className="hidden text-[11px] md:inline">{weekdayAbbr(d.date).slice(0, 2)}</span>
            </div>
          ))}
        </div>
        <div className="relative h-[150px]">
          {ticks.map((tick) => (
            <div
              key={tick}
              className="absolute inset-x-0 border-t border-border"
              style={{ top: `${((max - tick) / max) * 100}%` }}
            >
              <span className="absolute -top-2 -left-8 w-6 text-right text-[10.5px] text-muted-foreground md:-left-9 md:w-7">
                {tick}
              </span>
            </div>
          ))}
          <div className="absolute inset-0 grid items-end" style={cols}>
            {days.map((d) => {
              const mm = d.rainMm ?? 0;
              const heavy = mm >= HEAVY_MM;
              return (
                <div
                  key={d.date}
                  className="flex h-full items-end justify-center"
                  title={fill(t.barLabel, { day: fullDay(d.date), mm: mmText(mm), chance: d.rainChancePct ?? "–" })}
                >
                  <div
                    data-heavy={heavy || undefined}
                    className={cn("w-[64%] rounded-t-[4px]", heavy ? "bg-rain-heavy" : "bg-rain")}
                    style={{ height: mm > 0 ? `max(2px, ${(Math.min(mm, max) / max) * 100}%)` : 0 }}
                  />
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-1 grid text-center text-[10.5px] text-muted-foreground" style={cols}>
          {days.map((d) => (
            <span key={d.date}>{Number(d.date.slice(8, 10))}</span>
          ))}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[3px] bg-rain" aria-hidden />
          {t.rain}
        </span>
        <span className="flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[3px] bg-rain-heavy" aria-hidden />
          {fill(t.heavy, { mm: HEAVY_MM })}
        </span>
        <span>
          {t.total} <b className="text-foreground">{fill(strings.advice.season.mm, { mm: mmText(advice.rain.totalMm) })}</b>
          {advice.rain.normalMm !== null && <> · {fill(t.normal, { mm: mmText(advice.rain.normalMm) })}</>}
        </span>
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-background px-3 py-2.5 text-[13px]" data-testid="rain-caption">
        <MessageSquareQuote className="mt-0.5 size-[15px] shrink-0" aria-hidden />
        <span>{rainCaption(advice)}</span>
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        {strings.chart.source}: {t.source}
      </p>
      <div className="mt-2">
        <TableView
          title={t.title}
          columns={[
            { key: "day", label: t.columns.day },
            { key: "weather", label: t.columns.weather },
            { key: "rain", label: t.columns.rain, numeric: true },
            { key: "chance", label: t.columns.chance, numeric: true },
          ]}
          rows={days.map((d) => ({
            day: fullDay(d.date),
            weather: weatherLabel(d.weatherCode),
            rain: d.rainMm === null ? "–" : mmText(d.rainMm),
            chance: d.rainChancePct ?? "–",
          }))}
        />
      </div>
    </Panel>
  );
}
