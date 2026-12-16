// What the Market page shows (FP-5.1, ADR 0011): the nearest wholesale market with recent prices (or the one chosen),
// a card per commodity with the month-on-month change and the last 8 months, and maize across all markets. Pure.
import { COMMODITIES, COMPARED } from "@/lib/market/commodities";
import { addMonths, monthsBetween, monthOf } from "@/lib/market/month";
import { COMMODITY_KEYS, type CommodityKey, type Market, type MarketSet, type PricePoint } from "@/lib/schemas/market";

/** A market counts when it has a price in the last 12 months, this month included. */
export const RECENT_MONTHS = 12;
/** The arrow compares with the previous month that has a price, if it is at most this many months earlier. */
export const CHANGE_MAX_GAP_MONTHS = 6;
/** Below this change (in %) prices are "about the same". */
export const SAME_PCT = 0.5;
export const SPARK_MONTHS = 8;
/** In the comparison, each market's latest price counts if it is at most this many months older than the newest. */
export const COMPARE_MAX_LAG_MONTHS = 2;

export type Direction = "up" | "down" | "same";

export type PriceCard = {
  key: CommodityKey;
  bagKg: number;
  latest: PricePoint | null;
  change: { pct: number; direction: Direction; vs: string } | null;
  /** SPARK_MONTHS months ending at the latest price, oldest first; null where WFP has no price. */
  spark: { month: string; price: number | null }[];
};

export type ComparisonRow = { code: string; name: string; month: string; bagPrice: number; perKg: number; chosen: boolean };

export type MarketView = {
  market: { code: string; name: string; distanceKm: number };
  isNearest: boolean;
  options: { code: string; name: string; distanceKm: number }[];
  cards: PriceCard[];
  comparison: { commodity: CommodityKey; rows: ComparisonRow[] };
};

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const x =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

const latestOf = (m: Market): string | null =>
  COMMODITY_KEYS.map((k) => m.prices[k].at(-1)?.month ?? null).reduce<string | null>((a, b) => (b && (!a || b > a) ? b : a), null);

const isRecent = (month: string, nowMonth: string) => monthsBetween(month, nowMonth) < RECENT_MONTHS;

export function priceCard(key: CommodityKey, points: readonly PricePoint[], nowMonth: string): PriceCard {
  const { bagKg } = COMMODITIES[key];
  const last = points.at(-1);
  if (!last || !isRecent(last.month, nowMonth)) return { key, bagKg, latest: null, change: null, spark: [] };
  const prev = points.at(-2);
  let change: PriceCard["change"] = null;
  if (prev && monthsBetween(prev.month, last.month) <= CHANGE_MAX_GAP_MONTHS) {
    const pct = Math.round(((last.price - prev.price) / prev.price) * 1000) / 10;
    change = { pct, direction: Math.abs(pct) < SAME_PCT ? "same" : pct > 0 ? "up" : "down", vs: prev.month };
  }
  const byMonth = new Map(points.map((p) => [p.month, p.price]));
  const spark = Array.from({ length: SPARK_MONTHS }, (_, i) => {
    const month = addMonths(last.month, i - SPARK_MONTHS + 1);
    return { month, price: byMonth.get(month) ?? null };
  });
  return { key, bagKg, latest: last, change, spark };
}

function comparison(markets: readonly Market[], chosen: string): MarketView["comparison"] {
  const commodity = COMPARED;
  const latest = markets
    .map((m) => ({ m, p: m.prices[commodity].at(-1) }))
    .filter((x): x is { m: Market; p: PricePoint } => !!x.p);
  const newest = latest.reduce((a, x) => (x.p.month > a ? x.p.month : a), "");
  const rows = latest
    .filter((x) => monthsBetween(x.p.month, newest) <= COMPARE_MAX_LAG_MONTHS)
    .map(({ m, p }) => ({
      code: m.code,
      name: m.name,
      month: p.month,
      bagPrice: p.price,
      perKg: Math.round(p.price / COMMODITIES[commodity].bagKg),
      chosen: m.code === chosen,
    }))
    .sort((a, b) => b.perKg - a.perKg || a.name.localeCompare(b.name));
  return { commodity, rows };
}

/** The page's data, or null when no market has a recent price. `choose` is a market code from the URL. */
export function marketView(set: MarketSet, at: { lat: number; lon: number }, now: Date, choose?: string): MarketView | null {
  const nowMonth = monthOf(now);
  const recent = set.markets.filter((m) => {
    const last = latestOf(m);
    return last !== null && isRecent(last, nowMonth);
  });
  if (!recent.length) return null;
  const options = recent
    .map((m) => ({ code: m.code, name: m.name, distanceKm: Math.round(distanceKm(at, m)) }))
    .sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name));
  const nearest = options[0];
  const market = options.find((o) => o.code === choose) ?? nearest;
  const data = recent.find((m) => m.code === market.code)!;
  return {
    market,
    isNearest: market.code === nearest.code,
    options,
    cards: COMMODITY_KEYS.map((k) => priceCard(k, data.prices[k], nowMonth)),
    comparison: comparison(recent, market.code),
  };
}
