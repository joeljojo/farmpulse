// The 16-day table (mockup .fc): day, weather icon, high/low, rain, chance bar, wind (hidden on phones) and what the day
// is good for. A real table with a caption and column headers, so it reads row by row with a keyboard or screen
// reader; the weather word is in the icon cell for screen readers. Today's row is highlighted and marked.
import { Panel } from "@/components/advice/panel";
import { WeatherIcon } from "@/components/weather/weather-icon";
import { mmText } from "@/lib/advice/reason-text";
import { rulesConfig } from "@/lib/advice/rules.config";
import type { Status } from "@/lib/advice/rules/types";
import { weekdayAndDay } from "@/lib/format/dates";
import { weatherLabel } from "@/lib/format/weather-code";
import type { ForecastDay } from "@/lib/forecast/forecast";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";

const t = strings.forecast;

const PILL: Record<Status, string> = {
  good: "bg-good-bg text-good-ink",
  caution: "bg-warn-bg text-warn",
  avoid: "bg-danger-bg text-danger",
};

const num = (v: number | null, f: (n: number) => string) => (v === null ? t.none : f(v));

export function ForecastTable({ days, today }: { days: ForecastDay[]; today: string }) {
  const th = "px-2 py-2 text-left text-[11.5px] font-semibold text-muted-foreground";
  return (
    <Panel>
      <table className="w-full border-collapse text-sm num" data-testid="forecast-table">
        <caption className="sr-only">{t.tableTitle}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={th}>
              {t.columns.day}
            </th>
            <th scope="col" className={th}>
              <span className="sr-only">{t.columns.weather}</span>
            </th>
            <th scope="col" className={th}>
              {t.columns.highLow}
            </th>
            <th scope="col" className={th}>
              {t.columns.rain}
            </th>
            <th scope="col" className={th}>
              {t.columns.chance}
            </th>
            <th scope="col" className={cn(th, "max-[820px]:hidden")}>
              {t.columns.wind}
            </th>
            <th scope="col" className={th}>
              {t.columns.goodFor}
            </th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const isToday = d.date === today;
            const pct = d.rainChancePct === null ? null : Math.round(d.rainChancePct);
            return (
              <tr
                key={d.date}
                aria-current={isToday ? "date" : undefined}
                className={cn("border-b border-border last:border-0", isToday && "bg-accent-soft")}
              >
                <th scope="row" className="px-2 py-2 text-left font-bold">
                  {weekdayAndDay(d.date)}
                  {isToday && <span className="sr-only"> ({t.todayMark})</span>}
                </th>
                <td className="px-2 py-2">
                  <WeatherIcon code={d.weatherCode} className="size-5" />
                  <span className="sr-only">{weatherLabel(d.weatherCode)}</span>
                </td>
                <td className="px-2 py-2 whitespace-nowrap max-[820px]:whitespace-normal">
                  <b>{num(d.tempMaxC, (n) => `${Math.round(n)}°`)}</b>{" "}
                  <span className="text-muted-foreground">{num(d.tempMinC, (n) => `${Math.round(n)}°`)}</span>
                </td>
                <td className="px-2 py-2">{num(d.rainMm, (n) => fill(t.rainMm, { mm: mmText(n) }))}</td>
                <td className="px-2 py-2">
                  {pct === null ? (
                    t.none
                  ) : (
                    <span className="flex flex-wrap items-center gap-x-1.5" title={fill(t.chanceLabel, { pct })}>
                      <span aria-hidden className="inline-block h-[7px] w-[70px] overflow-hidden rounded-md bg-chip">
                        <span className="block h-full bg-rain" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-[11px]">{fill(t.chance, { pct })}</span>
                    </span>
                  )}
                </td>
                <td className="px-2 py-2 whitespace-nowrap max-[820px]:hidden">
                  {num(d.windMaxKmh, (n) => fill(t.wind, { kmh: Math.round(n) }))}
                </td>
                <td className="px-2 py-2 text-xs">
                  {d.goodFor ? (
                    <span
                      data-good-for={d.goodFor.key}
                      className={cn("inline-block rounded-full px-2 py-0.5 font-semibold", PILL[d.goodFor.status])}
                    >
                      {t.goodFor[d.goodFor.key]}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{t.goodFor.unknown}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted-foreground">
        {fill(t.goodForNote, {
          heavy: rulesConfig.plant.heavyRainDayMm,
          dry: rulesConfig.dryDayMm,
          wind: rulesConfig.spray.windyUpToKmh,
        })}{" "}
        {strings.chart.source}: {t.source}
      </p>
    </Panel>
  );
}
