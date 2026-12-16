// "Which crops suit this week?" (mockup): per crop, this week's status, the reason and paired bars of the 7-day water
// need against the useful rain (one unit, mm). The bars sit in their own column on wide screens and under the reason
// on phones; the caption and the table view give the same numbers in words (spec 1.7).
import { Info, MessageSquareQuote } from "lucide-react";
import { STATUS_STYLE } from "@/components/advice/today-card";
import { TableView } from "@/components/charts/table-view";
import { mmText } from "@/lib/advice/reason-text";
import { rulesConfig } from "@/lib/advice/rules.config";
import type { CropRow, CropWeek } from "@/lib/crops/crop-week";
import { cropReason, cropsCaption } from "@/lib/crops/text";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";

const t = strings.cropsPage;
const mm = (v: number) => fill(t.mm, { mm: mmText(v) });

function WaterBars({ row, max }: { row: CropRow; max: number }) {
  const bars: [string, number, string][] = [
    [t.needs, row.balance.useMm, "bg-strong"],
    [t.usefulRain, row.balance.usefulRainMm, "bg-rain"],
  ];
  return (
    <div className="flex flex-col gap-1.5" aria-hidden>
      {bars.map(([label, value, color]) => (
        <div key={label} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3.5rem] items-center gap-2">
          <span className="text-xs text-muted-foreground">{label}</span>
          <span className="h-3 overflow-hidden rounded-[3px] bg-chip">
            <span className={cn("block h-full", color)} style={{ width: `${(value / max) * 100}%` }} />
          </span>
          <span className="num text-right text-[11px] text-muted-foreground">{mm(value)}</span>
        </div>
      ))}
    </div>
  );
}

export function CropsTable({ week }: { week: CropWeek }) {
  const max = Math.max(1, ...week.crops.flatMap((c) => [c.balance.useMm, c.balance.usefulRainMm])) * 1.1;
  const th = "px-3 py-2.5 text-left text-[11.5px] font-semibold tracking-[0.04em] text-muted-foreground uppercase";
  const c = rulesConfig.irrigate;
  return (
    <>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <table className="w-full border-collapse text-sm" data-testid="crops-table">
          <caption className="sr-only">{t.tableTitle}</caption>
          <thead className="bg-background">
            <tr className="border-b border-border">
              <th scope="col" className={th}>
                {t.columns.crop}
              </th>
              <th scope="col" className={th}>
                {t.columns.status}
              </th>
              <th scope="col" className={th}>
                {t.columns.why}
              </th>
              <th scope="col" className={cn(th, "w-[34%] max-[820px]:hidden")}>
                {t.columns.water}
              </th>
            </tr>
          </thead>
          <tbody>
            {week.crops.map((row) => {
              const { box, Icon } = STATUS_STYLE[row.status];
              return (
                <tr
                  key={row.crop}
                  className="border-b border-border align-middle last:border-0"
                  data-crop={row.crop}
                  data-status={row.status}
                >
                  <th scope="row" className="px-3 py-3 text-left font-bold">
                    {strings.crops.names[row.crop]}
                  </th>
                  <td className="px-3 py-3">
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", box)}>
                      <Icon className="size-3.5" aria-hidden />
                      {strings.status[row.status]}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-[13px]">
                    <p data-testid={`reason-${row.crop}`}>{cropReason(row, week.today)}</p>
                    <div className="mt-2 min-[821px]:hidden">
                      <WaterBars row={row} max={max} />
                    </div>
                  </td>
                  <td className="px-3 py-3 max-[820px]:hidden">
                    <WaterBars row={row} max={max} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        <p
          className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-[13px]"
          data-testid="crops-caption"
        >
          <MessageSquareQuote className="mt-0.5 size-[15px] shrink-0" aria-hidden />
          <span>{cropsCaption(week)}</span>
        </p>
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-px size-[13px] shrink-0" aria-hidden />
          {fill(t.note, { pct: Math.round(c.usefulRainFactor * 100), min: c.usefulRainMinMm })}
        </p>
        <p className="text-xs text-muted-foreground">
          {strings.chart.source}: {t.source}
        </p>
        <TableView
          title={t.chartTitle}
          columns={[
            { key: "crop", label: t.tableColumns.crop },
            { key: "need", label: t.tableColumns.need, numeric: true },
            { key: "rain", label: t.tableColumns.rain, numeric: true },
            { key: "gap", label: t.tableColumns.gap, numeric: true },
          ]}
          rows={week.crops.map((r) => ({
            crop: strings.crops.names[r.crop],
            need: mmText(r.balance.useMm),
            rain: mmText(r.balance.usefulRainMm),
            gap: mmText(r.balance.gapMm),
          }))}
        />
      </div>
    </>
  );
}
