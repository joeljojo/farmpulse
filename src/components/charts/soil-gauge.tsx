import { strings } from "@/lib/strings";

export type SoilWetness = "dry" | "moist" | "wet";

const LEVELS: SoilWetness[] = ["dry", "moist", "wet"];
const FILL: Record<SoilWetness, string> = { dry: "var(--warn)", moist: "var(--good)", wet: "var(--rain)" };

/**
 * Single-state gauge (spec 1.7: gauges only for a single state).
 * Three equal bands — Dry / Moist / Wet against this cell's 1991–2020 terciles — with the state as a word.
 * `position` (0–1) places the needle within the whole range.
 */
export function SoilGauge({ state, position }: { state: SoilWetness; position: number }) {
  const r = 70;
  const cx = 90;
  const cy = 84;
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from);
    const a1 = Math.PI * (1 - to);
    const p = (a: number) => `${cx + r * Math.cos(a)} ${cy - r * Math.sin(a)}`;
    return `M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`;
  };
  const clamped = Math.min(1, Math.max(0, position));
  const needle = Math.PI * (1 - clamped);

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 180 100" className="w-48" role="presentation">
        {LEVELS.map((level, i) => (
          <path
            key={level}
            d={arc(i / 3 + 0.01, (i + 1) / 3 - 0.01)}
            stroke={FILL[level]}
            strokeWidth={14}
            fill="none"
            opacity={level === state ? 1 : 0.3}
          />
        ))}
        <line
          x1={cx}
          y1={cy}
          x2={cx + (r - 18) * Math.cos(needle)}
          y2={cy - (r - 18) * Math.sin(needle)}
          stroke="var(--foreground)"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r={5} fill="var(--foreground)" />
      </svg>
      <p className="text-lg font-semibold">{strings.soil[state]}</p>
      <div className="flex w-48 justify-between text-xs text-muted-foreground">
        {LEVELS.map((l) => (
          <span key={l}>{strings.soil[l]}</span>
        ))}
      </div>
    </div>
  );
}
