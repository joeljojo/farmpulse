// What the map page shows for one period (FP-4.3): counties ranked by rain, the visitor's county, the wettest and
// driest five and the caption. Pure, from the stored areaMaps/latest record.
import type { Period } from "@/lib/map/area-map-types";
import { stepOf } from "@/lib/map/bins";
import type { AreaMap } from "@/lib/schemas/area-map";
import { fill, strings } from "@/lib/strings";

const t = strings.map;

/** The map page shows whole millimetres (mockup). */
export const wholeMm = (mm: number) => String(Math.round(mm));
export const LIST_LENGTH = 5;

export type MapRow = { slug: string; name: string; mm: number | null; rank: number | null; step: number | null };

export type MapView = {
  period: Period;
  /** Wettest first; counties without data last. */
  rows: MapRow[];
  yours: MapRow | null;
  /** Other counties with less rain than the visitor's, and how many others have data. */
  wetterThan: number | null;
  others: number;
  wettest: MapRow[];
  /** Driest first. */
  driest: MapRow[];
  max: number;
};

export function mapView(map: AreaMap, period: Period, countySlug: string): MapView {
  const rows: MapRow[] = map.counties
    .map((c) => {
      const mm = period === 7 ? c.rain7Mm : c.rain16Mm;
      return { slug: c.slug, name: c.name, mm, rank: period === 7 ? c.rank7 : c.rank16, step: stepOf(mm, period) };
    })
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.name.localeCompare(b.name));
  const known = rows.filter((r) => r.mm !== null);
  const yours = rows.find((r) => r.slug === countySlug) ?? null;
  const others = known.filter((r) => r.slug !== countySlug).length;
  const wetterThan =
    yours?.mm == null ? null : known.filter((r) => r.slug !== countySlug && (r.mm as number) < (yours.mm as number)).length;
  return {
    period,
    rows,
    yours,
    wetterThan,
    others,
    wettest: known.slice(0, LIST_LENGTH),
    driest: known.slice(-LIST_LENGTH).reverse(),
    max: Math.max(1, ...known.map((r) => r.mm as number)),
  };
}

export function wetterText(v: MapView): string | null {
  if (v.wetterThan === null) return null;
  if (v.wetterThan === 0) return t.wetterThanNone;
  if (v.wetterThan === v.others) return fill(t.wetterThanAll, { others: v.others });
  return fill(t.wetterThan, { n: v.wetterThan, others: v.others });
}

export function mapCaption(v: MapView): string {
  const wet = v.wettest[0];
  const dry = v.driest[0];
  if (!wet || !dry) return "";
  const first = fill(t.caption, {
    wettest: wet.name,
    wettestMm: wholeMm(wet.mm ?? 0),
    driest: dry.name,
    driestMm: wholeMm(dry.mm ?? 0),
  });
  const yours = v.yours?.mm != null ? ` ${fill(t.captionYours, { county: v.yours.name, mm: wholeMm(v.yours.mm) })}` : "";
  const wetter = wetterText(v);
  return `${first}${yours}${wetter && yours ? ` ${wetter}.` : ""}`;
}
