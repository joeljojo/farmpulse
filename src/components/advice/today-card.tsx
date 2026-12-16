// Today card (mockup .today): conditions now and a one-line verdict.
import { CircleCheck, CircleX, Droplets, SunMedium, TriangleAlert, Wind, type LucideIcon } from "lucide-react";
import type { Advice } from "@/lib/advice/advice";
import { reasonText } from "@/lib/advice/reason-text";
import type { Status } from "@/lib/advice/rules/types";
import { fullDay } from "@/lib/format/dates";
import { WeatherIcon } from "@/components/weather/weather-icon";
import { weatherLabel } from "@/lib/format/weather-code";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const t = strings.advice.today;

export const STATUS_STYLE: Record<Status, { box: string; Icon: LucideIcon }> = {
  good: { box: "bg-good-bg text-good-ink", Icon: CircleCheck },
  caution: { box: "bg-warn-bg text-warn", Icon: TriangleAlert },
  avoid: { box: "bg-danger-bg text-danger", Icon: CircleX },
};

const orDash = (v: number | null, f: (n: number) => string) => (v === null ? t.none : f(v));

export function TodayCard({ advice }: { advice: Advice }) {
  const c = advice.current;
  const verdict = STATUS_STYLE[c.verdict.status];
  const stats: [LucideIcon, string, string][] = [
    [Droplets, t.rainChance, orDash(c.rainChancePct, (n) => `${Math.round(n)}%`)],
    [Wind, t.wind, orDash(c.windKmh, (n) => fill(t.windValue, { kmh: Math.round(n) }))],
    [SunMedium, t.sunshine, orDash(c.sunshineHours, (n) => fill(t.sunshineValue, { hours: Math.round(n) }))],
  ];
  return (
    <Panel className="flex flex-col" labelledBy="today-title">
      <h2 id="today-title" className="text-xs text-muted-foreground">
        {fill(t.title, { date: fullDay(advice.today) })}
      </h2>
      <div className="my-2.5 flex items-center gap-3.5">
        <WeatherIcon code={c.weatherCode} className="size-[52px] shrink-0" strokeWidth={1.75} />
        <div>
          <p className="num text-[44px] leading-none font-bold tracking-[-0.03em]">
            <span className="sr-only">{weatherLabel(c.weatherCode)}, </span>
            {orDash(c.tempC, (n) => `${Math.round(n)}°`)}
          </p>
          {c.minC !== null && <p className="text-xs text-muted-foreground">{fill(t.low, { minC: Math.round(c.minC) })}</p>}
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-4 text-xs">
        {stats.map(([StatIcon, label, value]) => (
          <div key={label}>
            <StatIcon className="size-[15px]" aria-hidden />
            <dt className="text-[11px] text-muted-foreground">{label}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <p
        data-testid="today-verdict"
        className={cn("mt-3.5 flex items-center gap-2 rounded-lg px-3 py-2.5 font-semibold", verdict.box)}
      >
        <verdict.Icon className="size-4 shrink-0" aria-hidden />
        <span>
          <span className="sr-only">{strings.status[c.verdict.status]}: </span>
          {reasonText(c.verdict, advice.today)}
        </span>
      </p>
    </Panel>
  );
}
