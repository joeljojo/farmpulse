import type { SoilWetness } from "@/lib/advice/rules/types";
import { strings } from "@/lib/strings";

export type { SoilWetness };

const LEVELS: SoilWetness[] = ["dry", "moist", "wet"];
const STROKE: Record<SoilWetness, string> = { dry: "var(--warn)", moist: "var(--good)", wet: "var(--rain)" };

/**
 * Single-state gauge (spec 1.7: gauges only for a single state), drawn as in the mockup.
 * Three equal bands — Dry / Moist / Wet against this cell's 1991–2020 terciles — with the state as a word.
 * `position` (0–1) places the needle within the whole range. The picture is decorative: the word is real text.
 */
export function SoilGauge({ state, position }: { state: SoilWetness; position: number }) {
  const cx = 110;
  const cy = 104;
  const r = 84;
  const seg = Math.PI / LEVELS.length;
  const point = (a: number, radius: number) => [cx - radius * Math.cos(a), cy - radius * Math.sin(a)] as const;
  const arc = (a0: number, a1: number) => {
    const [x0, y0] = point(a0, r);
    const [x1, y1] = point(a1, r);
    return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`;
  };
  const angle = Math.PI * Math.min(1, Math.max(0, position));
  const [nx, ny] = point(angle, r - 18);

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="-20 -26 260 166" className="w-full max-w-[260px]" aria-hidden>
        {LEVELS.map((level, i) => {
          const [lx, ly] = point((i + 0.5) * seg, r + 24);
          return (
            <g key={level}>
              <path
                d={arc(i * seg + 0.03, (i + 1) * seg - 0.03)}
                stroke={STROKE[level]}
                strokeWidth={16}
                fill="none"
                strokeLinecap="round"
                opacity={0.9}
              />
              <text x={lx} y={ly + 4} textAnchor="middle" className="fill-muted-foreground text-[11px] font-semibold">
                {strings.soil[level]}
              </text>
            </g>
          );
        })}
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--foreground)" strokeWidth={4} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={7} fill="var(--foreground)" />
      </svg>
      <p className="-mt-6 text-[15px] font-bold">{strings.soil[state]}</p>
    </div>
  );
}
