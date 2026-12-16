// Crop chips and stage selector (mockup .cropbar). The choice lives in the URL (?crop=&stage=), so a link can be shared.
import Link from "next/link";
import { CROP_KEYS, STAGE_KEYS, stageWeeks, type CropKey, type StageKey } from "@/lib/advice/crops";
import { adviceHref, type AreaLink } from "@/lib/places/href";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { StageSelect } from "./stage-select";

const t = strings.crops;

export function stageLabel(crop: CropKey, stage: StageKey): string {
  const weeks = stageWeeks(crop, stage);
  const name = t.stages[stage];
  return weeks ? fill(t.stageWeeks, { stage: name, from: weeks.from, to: weeks.to }) : name;
}

export function CropBar({ area, crop, stage }: { area: AreaLink; crop: CropKey; stage: StageKey }) {
  const options = STAGE_KEYS.map((s) => ({ value: s, label: stageLabel(crop, s), href: adviceHref(area, { crop, stage: s }) }));
  return (
    <div className="mb-3.5 flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground" id="crop-label">
        {t.label}
      </span>
      <ul className="contents" aria-labelledby="crop-label">
        {CROP_KEYS.map((c) => {
          const on = c === crop;
          return (
            <li key={c} className="contents">
              <Link
                href={adviceHref(area, { crop: c, stage })}
                scroll={false}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[12.5px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  on ? "border-transparent bg-strong text-on-strong" : "border-border bg-card hover:bg-background",
                )}
              >
                {t.names[c]}
              </Link>
            </li>
          );
        })}
      </ul>
      {crop !== "any" && <StageSelect label={t.stageLabel} value={stage} options={options} />}
    </div>
  );
}
