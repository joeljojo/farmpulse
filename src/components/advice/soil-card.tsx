// Soil wetness (FP-3.4 on the page): a Dry / Moist / Wet gauge against this cell's 1991–2020 terciles.
import { SoilGauge } from "@/components/charts/soil-gauge";
import { TableView } from "@/components/charts/table-view";
import type { Advice } from "@/lib/advice/advice";
import { dayName, fullDay } from "@/lib/format/dates";
import { fill, strings } from "@/lib/strings";
import { Panel } from "./panel";

const t = strings.advice.soil;
const ORDER = { dry: 0, moist: 1, wet: 2 } as const;

export function soilCaption(advice: Advice): string {
  const now = advice.soil?.today;
  if (!advice.soil) return t.pending;
  if (!now) return t.unknown;
  const later = advice.soil.later;
  let text = t[now.state];
  if (later && later.state !== now.state) {
    const template = ORDER[later.state] > ORDER[now.state] ? t.wetter : t.drier;
    text += ` ${fill(template, { day: dayName(later.date, advice.today) })}`;
  }
  return text;
}

export function SoilCard({ advice }: { advice: Advice }) {
  const now = advice.soil?.today ?? null;
  const readings = [advice.soil?.today, advice.soil?.later].filter((r) => r != null);
  return (
    <Panel title={t.title} aside={t.depth} labelledBy="soil-title">
      {now && (
        <div className="flex justify-center">
          <SoilGauge state={now.state} position={now.position} />
        </div>
      )}
      <p className="text-center text-xs" data-testid="soil-caption">
        {soilCaption(advice)}
      </p>
      {now && (
        <>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {strings.chart.source}: {t.source}
          </p>
          <div className="mt-2">
            <TableView
              title={t.title}
              columns={[
                { key: "day", label: t.columns.day },
                { key: "state", label: t.columns.state },
              ]}
              rows={readings.map((r) => ({ day: fullDay(r.date), state: strings.soil[r.state] }))}
            />
          </div>
        </>
      )}
    </Panel>
  );
}
