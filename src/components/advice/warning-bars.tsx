// Warning bar (mockup .warnbar): one bar per warning, most severe first (FP-3.3).
import { CloudRainWind, Leaf, Sun, ThermometerSnowflake, ThermometerSun, Wind, type LucideIcon } from "lucide-react";
import { warningText } from "@/lib/advice/reason-text";
import type { WarningKey } from "@/lib/advice/rules.config";
import type { Warning } from "@/lib/advice/rules/warnings";
import { strings } from "@/lib/strings";

const ICONS: Record<WarningKey, LucideIcon> = {
  heavyRain: CloudRainWind,
  strongWind: Wind,
  heat: ThermometerSun,
  drySpell: Sun,
  cold: ThermometerSnowflake,
  fungal: Leaf,
};

export function WarningBars({ warnings, today }: { warnings: Warning[]; today: string }) {
  if (warnings.length === 0) return null;
  return (
    <section aria-label={strings.advice.warnings.label} className="flex flex-col gap-2">
      {warnings.map((w) => {
        const Icon = ICONS[w.key];
        const { title, advice } = warningText(w, today);
        return (
          <div
            key={w.key}
            data-testid={`warning-${w.key}`}
            className="flex items-start gap-3 rounded-[10px] border border-l-[5px] border-danger bg-danger-bg px-3.5 py-3 text-foreground"
          >
            <Icon className="mt-px size-[18px] shrink-0 text-danger" aria-hidden />
            <p>
              <b>{title}</b> {advice}
            </p>
          </div>
        );
      })}
    </section>
  );
}
