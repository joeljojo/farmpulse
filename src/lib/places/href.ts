// The advice URL for an area (spec 2.3 step 4): /advice/{county}/{sub-county}?lat=&lon= with grid coordinates, plus
// the crop and stage when they are not the defaults (FP-3.5). Browser-safe.
import { DEFAULT_CROP, DEFAULT_STAGE, isCropKey, isStageKey, type CropKey, type StageKey } from "@/lib/advice/crops";
import { roundToGrid } from "@/lib/advice/grid";

export type AreaLink = { countySlug: string; subcountySlug: string; lat: number; lon: number };
export type CropChoice = { crop?: CropKey; stage?: StageKey };

export function adviceHref({ countySlug, subcountySlug, lat, lon }: AreaLink, choice: CropChoice = {}): string {
  const q = new URLSearchParams({ lat: roundToGrid(lat).toFixed(1), lon: roundToGrid(lon).toFixed(1) });
  if (choice.crop && choice.crop !== DEFAULT_CROP) q.set("crop", choice.crop);
  // "Any crop" has no stages.
  if (choice.stage && choice.stage !== DEFAULT_STAGE && choice.crop !== "any") q.set("stage", choice.stage);
  return `/advice/${encodeURIComponent(countySlug)}/${encodeURIComponent(subcountySlug)}?${q}`;
}

/** The crop and stage from the URL; unknown values fall back to the defaults. */
export function cropChoice(search: { crop?: string | string[]; stage?: string | string[] }): Required<CropChoice> {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const crop = one(search.crop);
  const stage = one(search.stage);
  return { crop: isCropKey(crop) ? crop : DEFAULT_CROP, stage: isStageKey(stage) ? stage : DEFAULT_STAGE };
}
