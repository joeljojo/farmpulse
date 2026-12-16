// "Planting windows" (mockup): for each crop, when to plant (when the rains start, usually between the 1991–2020
// quartiles of the onset at this spot) and how long it takes to harvest (FAO-56 stage lengths, crops.ts).
import { Info } from "lucide-react";
import { Panel } from "@/components/advice/panel";
import { rulesConfig } from "@/lib/advice/rules.config";
import { shortDate } from "@/lib/format/dates";
import type { SeasonOutlook } from "@/lib/season/outlook";
import { fill, strings } from "@/lib/strings";

const t = strings.season.windows;
const DAYS_PER_MONTH = 30;

export function PlantingWindows({ windows }: { windows: SeasonOutlook["windows"] }) {
  const when = windows.usual
    ? fill(t.window, { from: shortDate(windows.usual.from), to: shortDate(windows.usual.to) })
    : t.windowUnknown;
  return (
    <Panel
      title={fill(t.title, { season: strings.advice.seasons[windows.season], year: windows.year })}
      labelledBy="windows-title"
    >
      <ul className="flex flex-col" data-testid="planting-windows">
        {windows.crops.map(({ crop, days }) => (
          <li key={crop} className="border-b border-border py-2.5 first:pt-0">
            <b className="text-sm">{strings.crops.names[crop]}</b>
            <p className="text-xs text-muted-foreground">
              {when} ·{" "}
              {days >= 90
                ? fill(t.length, { months: Math.round(days / DAYS_PER_MONTH) })
                : fill(t.lengthDays, { days })}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-px size-[13px] shrink-0" aria-hidden />
        {fill(t.note, { mm: rulesConfig.onset.minRainMm, days: rulesConfig.onset.windowDays })}
      </p>
    </Panel>
  );
}
