// Kenya's 47 counties shaded by forecast rain (mockup "Area map"): --ramp-1..6 by the legend's steps, short labels and
// values on the larger counties, the visitor's sub-county outlined in amber with a pin. The SVG is one image for screen
// readers (named, with the caption); the grid and table views list every county in words (spec 1.7).
import { MapTooltip } from "@/components/map/map-tooltip";
import type { Period } from "@/lib/map/area-map-types";
import { isDarkStep, stepLabels } from "@/lib/map/bins";
import { KENYA_MAP, project } from "@/lib/map/kenya-map";
import { wholeMm, type MapView } from "@/lib/map/view";
import { fill, strings } from "@/lib/strings";

const t = strings.map;
const fillOf = (step: number | null) => (step === null ? "var(--chip)" : `var(--ramp-${step + 1})`);

export function Legend({ period }: { period: Period }) {
  const labels = stepLabels(period);
  return (
    <div className="flex items-end gap-2" role="group" aria-label={t.legendLabel}>
      <ul className="flex">
        {labels.map((label, i) => (
          <li key={label} className="flex w-10 flex-col items-center gap-1 md:w-11">
            <span aria-hidden className="h-2.5 w-full" style={{ background: fillOf(i) }} />
            <span className="text-[10px] whitespace-nowrap text-muted-foreground">{label}</span>
          </li>
        ))}
      </ul>
      <span className="pb-3 text-[11px] text-muted-foreground">{t.unit}</span>
    </div>
  );
}

type Props = {
  view: MapView;
  caption: string;
  /** The visitor's area: sub-county outline (projected path) and grid point. */
  area: { subcounty: string; outline: string | null; lat: number; lon: number };
};

export function CountyMap({ view, caption, area }: Props) {
  const byslug = new Map(view.rows.map((r) => [r.slug, r]));
  const [px, py] = project(area.lat, area.lon);
  const pinText = fill(t.pin, { subcounty: area.subcounty });
  // The pin label goes to the right of the pin, or to the left near the east edge.
  const right = px < KENYA_MAP.width * 0.62;
  const boxW = pinText.length * 6.2 + 14;

  return (
    <MapTooltip>
      <svg
        viewBox={`0 0 ${KENYA_MAP.width} ${KENYA_MAP.height}`}
        role="img"
        aria-label={`${fill(t.mapLabel, { days: view.period })} ${caption}`}
        className="mx-auto block h-auto w-full max-w-[560px]"
        data-testid="county-map"
      >
        {KENYA_MAP.counties.map((c) => {
          const row = byslug.get(c.slug);
          const value = row?.mm == null ? t.noData : fill(t.mm, { mm: wholeMm(row.mm) });
          return (
            <path
              key={c.slug}
              d={c.d}
              fill={fillOf(row?.step ?? null)}
              stroke="var(--card)"
              strokeWidth={0.8}
              strokeLinejoin="round"
              data-tip={fill(t.countyValue, { county: c.name, value })}
              className="cursor-pointer hover:brightness-95"
            >
              <title>{fill(t.countyValue, { county: c.name, value })}</title>
            </path>
          );
        })}
        {area.outline && (
          <path d={area.outline} fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeLinejoin="round" pointerEvents="none" />
        )}
        <g pointerEvents="none" fontFamily="inherit" textAnchor="middle">
          {KENYA_MAP.counties.map((c) => {
            const row = byslug.get(c.slug);
            if (!c.label || !row) return null;
            const ink = row.step !== null && isDarkStep(row.step) ? "var(--ramp-ink-inverse)" : "var(--ramp-ink)";
            return (
              <text key={c.slug} x={c.label[0]} y={c.label[1]} fill={ink} fontSize={9.5}>
                <tspan fontWeight={700}>{c.short}</tspan>
                <tspan x={c.label[0]} dy={11} fontSize={9}>
                  {row.mm == null ? "–" : wholeMm(row.mm)}
                </tspan>
              </text>
            );
          })}
        </g>
        <g pointerEvents="none">
          <rect
            x={right ? px + 9 : px - 9 - boxW}
            y={py - 20}
            width={boxW}
            height={18}
            rx={4}
            fill="var(--card)"
            stroke="var(--border)"
          />
          <text
            x={right ? px + 16 : px - 2 - boxW + 7}
            y={py - 7.5}
            fontSize={11}
            fontWeight={600}
            fill="var(--foreground)"
          >
            {pinText}
          </text>
          <path
            d={`M${px} ${py}c-1.5-5-7-8-7-13a7 7 0 1 1 14 0c0 5-5.5 8-7 13z`}
            fill="var(--strong)"
            stroke="var(--card)"
            strokeWidth={1.5}
          />
          <circle cx={px} cy={py - 13} r={2.6} fill="var(--card)" />
        </g>
      </svg>
    </MapTooltip>
  );
}
