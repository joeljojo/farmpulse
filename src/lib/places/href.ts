// Area page URLs (spec 2.3 step 4): /{tab}/{county}/{sub-county}?lat=&lon= with grid coordinates, plus the page's own
// choices when they are not the defaults: crop and stage (advice, crops; FP-3.5) and the map's period and view
// (FP-4.3), and the market chosen instead of the nearest (FP-5.1). Browser-safe.
import { DEFAULT_CROP, DEFAULT_STAGE, isCropKey, isStageKey, type CropKey, type StageKey } from "@/lib/advice/crops";
import { roundToGrid } from "@/lib/advice/grid";

export const AREA_TABS = ["advice", "forecast", "season", "map", "crops", "market", "ask"] as const;
export type AreaTab = (typeof AREA_TABS)[number];

export const MAP_PERIODS = ["7", "16"] as const;
export type MapPeriod = (typeof MAP_PERIODS)[number];
export const MAP_VIEWS = ["map", "grid", "table"] as const;
export type MapView = (typeof MAP_VIEWS)[number];

export type AreaLink = { countySlug: string; subcountySlug: string; lat: number; lon: number };
export type CropChoice = { crop?: CropKey; stage?: StageKey };
export type PageChoice = CropChoice & { days?: MapPeriod; view?: MapView; market?: string };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The non-default choices, in a fixed order. */
function setChoice(q: URLSearchParams, choice: PageChoice) {
  if (choice.crop && choice.crop !== DEFAULT_CROP) q.set("crop", choice.crop);
  // "Any crop" has no stages.
  if (choice.stage && choice.stage !== DEFAULT_STAGE && choice.crop !== "any") q.set("stage", choice.stage);
  if (choice.days && choice.days !== "7") q.set("days", choice.days);
  if (choice.view && choice.view !== "map") q.set("view", choice.view);
  if (choice.market && isMarketCode(choice.market)) q.set("market", choice.market);
}

export function areaHref(tab: AreaTab, { countySlug, subcountySlug, lat, lon }: AreaLink, choice: PageChoice = {}): string {
  const q = new URLSearchParams({ lat: roundToGrid(lat).toFixed(1), lon: roundToGrid(lon).toFixed(1) });
  setChoice(q, choice);
  return `/${tab}/${encodeURIComponent(countySlug)}/${encodeURIComponent(subcountySlug)}?${q}`;
}

export function adviceHref(area: AreaLink, choice: CropChoice = {}): string {
  return areaHref("advice", area, choice);
}

/** The crop and stage from the URL; unknown values fall back to the defaults. */
export function cropChoice(search: Search): Required<CropChoice> {
  const crop = one(search.crop);
  const stage = one(search.stage);
  return { crop: isCropKey(crop) ? crop : DEFAULT_CROP, stage: isStageKey(stage) ? stage : DEFAULT_STAGE };
}

/** The map's period and view from the URL, with defaults. */
export function mapChoice(search: Search): { days: MapPeriod; view: MapView } {
  const days = one(search.days);
  const view = one(search.view);
  return {
    days: (MAP_PERIODS as readonly string[]).includes(days ?? "") ? (days as MapPeriod) : "7",
    view: (MAP_VIEWS as readonly string[]).includes(view ?? "") ? (view as MapView) : "map",
  };
}

/** A WFP market code: digits only. */
export const isMarketCode = (v: unknown): v is string => typeof v === "string" && /^\d{1,12}$/.test(v);

/** The market chosen in the URL, if any. */
export function marketChoice(search: Search): string | undefined {
  const market = one(search.market);
  return isMarketCode(market) ? market : undefined;
}

/** Every choice in the URL, to carry across a redirect or between tabs. */
export function pageChoice(search: Search): PageChoice {
  return { ...cropChoice(search), ...mapChoice(search), market: marketChoice(search) };
}

/**
 * The same area on another tab, from the URL as it is (the tab bar). Without usable coordinates the link names only
 * the area, and that page redirects to the sub-county's own cell.
 */
export function tabHref(tab: AreaTab, countySlug: string, subcountySlug: string, search: Search): string {
  const lat = Number(one(search.lat));
  const lon = Number(one(search.lon));
  const choice = pageChoice(search);
  if (one(search.lat) && one(search.lon) && Number.isFinite(lat) && Number.isFinite(lon)) {
    return areaHref(tab, { countySlug, subcountySlug, lat, lon }, choice);
  }
  const q = new URLSearchParams();
  setChoice(q, choice);
  const query = q.toString();
  return `/${tab}/${encodeURIComponent(countySlug)}/${encodeURIComponent(subcountySlug)}${query ? `?${query}` : ""}`;
}
