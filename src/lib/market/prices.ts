// Market prices data (FP-5.1): Kenya's wholesale bag prices for the last 24 months from HDX HAPI, grouped by market
// and commodity, stored in Firestore markets/ken-wholesale. Rebuilt on the first visit after it is a day old
// (spec: market prices daily); when HDX is down, an older copy is shown.
import "server-only";

import { isFresh, readCache, writeCache, type CacheEntry } from "@/lib/firebase/cache";
import { wholesalePrices } from "@/lib/integrations/hdx";
import { COMMODITIES } from "@/lib/market/commodities";
import { addMonths, monthOf } from "@/lib/market/month";
import { COMMODITY_KEYS, marketSetSchema, type CommodityKey, type HdxPriceRow, type Market, type MarketSet, type PricePoint } from "@/lib/schemas/market";

export const MARKET_SET_ID = "ken-wholesale";
/** Prices change monthly; one refresh a day is plenty. */
export const MARKET_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** When HDX is down, an older copy is still shown (prices are monthly, so a week-old copy is still right). */
export const MARKET_STALE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** Spec 2.7: the last 24 months of prices. */
export const HISTORY_MONTHS = 24;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Groups HDX rows into markets with one KES bag price per commodity and month (the mean if WFP sent several). */
export function buildMarketSet(rows: readonly HdxPriceRow[], from: string): MarketSet {
  const byName = new Map(COMMODITY_KEYS.map((k) => [`${COMMODITIES[k].hdxName}|${COMMODITIES[k].unit}`, k] as const));
  type Draft = { code: string; name: string; lat: number; lon: number; sums: Map<string, { total: number; n: number }> };
  const markets = new Map<string, Draft>();
  for (const r of rows) {
    const key = byName.get(`${r.commodity_name}|${r.unit}`);
    if (!key || r.price_type !== "Wholesale" || r.currency_code !== "KES" || r.lat === null || r.lon === null) continue;
    const month = r.reference_period_start.slice(0, 7);
    if (month < from) continue;
    const m = markets.get(r.market_code) ?? { code: r.market_code, name: r.market_name, lat: r.lat, lon: r.lon, sums: new Map() };
    const id = `${key}|${month}`;
    const s = m.sums.get(id) ?? { total: 0, n: 0 };
    m.sums.set(id, { total: s.total + r.price, n: s.n + 1 });
    markets.set(r.market_code, m);
  }
  let to = from;
  const out: Market[] = [...markets.values()]
    .map((m) => {
      const prices = Object.fromEntries(COMMODITY_KEYS.map((k) => [k, [] as PricePoint[]])) as Record<CommodityKey, PricePoint[]>;
      for (const [id, { total, n }] of m.sums) {
        const [key, month] = id.split("|") as [CommodityKey, string];
        prices[key].push({ month, price: round2(total / n) });
        if (month > to) to = month;
      }
      for (const k of COMMODITY_KEYS) prices[k].sort((a, b) => a.month.localeCompare(b.month));
      return { code: m.code, name: m.name, lat: m.lat, lon: m.lon, prices };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return marketSetSchema.parse({ from, to, markets: out });
}

export type MarketDeps = {
  read: (now: Date) => Promise<CacheEntry<MarketSet> | null>;
  write: (set: MarketSet, fetchedAt: Date) => Promise<void>;
  fetchRows: (from: string) => Promise<HdxPriceRow[]>;
  now: () => Date;
};

const defaultDeps: MarketDeps = {
  read: (now) => readCache("markets", MARKET_SET_ID, marketSetSchema, { now }),
  write: (set, fetchedAt) => writeCache("markets", MARKET_SET_ID, set, { fetchedAt }),
  fetchRows: (from) => wholesalePrices(from),
  now: () => new Date(),
};

export type MarketSetResult = { set: MarketSet; fetchedAt: Date; ageMs: number; source: "cache" | "upstream" | "stale" };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const inFlight: { current?: Promise<MarketSetResult | null> } = {};

/** One Firestore read when fresh; otherwise one HDX call (shared by parallel requests). Null when nothing to show. */
export async function getMarketSet(overrides: Partial<MarketDeps> = {}): Promise<MarketSetResult | null> {
  const deps = { ...defaultDeps, ...overrides };
  let cached: CacheEntry<MarketSet> | null = null;
  try {
    cached = await deps.read(deps.now());
  } catch (error) {
    console.warn("markets: read failed", message(error));
  }
  if (cached && isFresh(cached, MARKET_MAX_AGE_MS)) return { set: cached.data, fetchedAt: cached.fetchedAt, ageMs: cached.ageMs, source: "cache" };
  inFlight.current ??= (async () => {
    try {
      const now = deps.now();
      const from = addMonths(monthOf(now), -(HISTORY_MONTHS - 1));
      const set = buildMarketSet(await deps.fetchRows(from), from);
      if (!set.markets.length) throw new Error("HDX sent no wholesale prices");
      try {
        await deps.write(set, now);
      } catch (error) {
        console.warn("markets: write failed", message(error));
      }
      return { set, fetchedAt: now, ageMs: 0, source: "upstream" as const };
    } catch (error) {
      console.error("markets: refresh failed", message(error));
      if (cached && isFresh(cached, MARKET_STALE_MAX_AGE_MS)) return { set: cached.data, fetchedAt: cached.fetchedAt, ageMs: cached.ageMs, source: "stale" as const };
      return null;
    }
  })().finally(() => {
    inFlight.current = undefined;
  });
  return inFlight.current;
}
