// FP-5.1: market prices. "Done when": fixture test; the page shows Gatundu's nearest market, which is in Nairobi.
// The fixture is HAPI's real wholesale answer for Kenya, recorded on 2026-12-16.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { hdxAppId, wholesalePrices, wholesalePricesUrl } from "@/lib/integrations/hdx";
import { addMonths, monthName, monthOf, monthsBetween } from "@/lib/market/month";
import { buildMarketSet, getMarketSet, MARKET_MAX_AGE_MS, type MarketDeps } from "@/lib/market/prices";
import { changeText, comparisonCaption, priceText } from "@/lib/market/text";
import { distanceKm, marketView, priceCard } from "@/lib/market/view";
import type { MarketSet } from "@/lib/schemas/market";

const FIXTURE = readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/hdx/wholesale-ken.json"), "utf8");
const NOW = new Date("2026-12-16T09:00:00Z");
const FROM = "2025-01";
/** Gatundu North's cell and Gatundu South's (the spike's demo cell). */
const GATUNDU_NORTH = { lat: -0.9, lon: 36.8 };
const GATUNDU_SOUTH = { lat: -1.0, lon: 36.9 };
const KANGEMI = "4626";
const KIBUYE = "5671";
const HOUR = 60 * 60 * 1000;

const fixtureFetch = vi.fn(async () => new Response(FIXTURE));

async function fixtureSet(): Promise<MarketSet> {
  return buildMarketSet(await wholesalePrices(FROM, { appId: "x", fetchImpl: fixtureFetch }), FROM);
}

describe("HDX adapter", () => {
  it("asks HAPI for Kenya's wholesale prices from the first day of a month, with the padded app identifier", () => {
    const url = new URL(wholesalePricesUrl("2025-01", 0, hdxAppId("YWJjOmRlZg")));
    expect(url.origin + url.pathname).toBe("https://hapi.humdata.org/api/v2/food-security-nutrition-poverty/food-prices-market-monitor");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      location_code: "KEN",
      price_type: "Wholesale",
      start_date: "2025-01-01",
      output_format: "json",
      limit: "10000",
      offset: "0",
      app_identifier: "YWJjOmRlZg==",
    });
  });

  it("refuses to call HAPI without an app identifier", () => {
    expect(() => hdxAppId("")).toThrow(/HDX_APP_ID/);
  });

  it("reads one page when it holds fewer than 10,000 rows", async () => {
    fixtureFetch.mockClear();
    const rows = await wholesalePrices(FROM, { appId: "x", fetchImpl: fixtureFetch });
    expect(rows).toHaveLength(327);
    expect(fixtureFetch).toHaveBeenCalledTimes(1);
  });
});

describe("buildMarketSet", () => {
  it("keeps the four commodities' bag prices per market and month, from the first month asked for", async () => {
    const set = await fixtureSet();
    expect(set.from).toBe(FROM);
    expect(set.to).toBe("2026-10");
    expect(set.markets.map((m) => m.name)).toEqual([
      "Eldoret town (Uasin Gishu)",
      "Kangemi (Nairobi)",
      "Kathonzweni (Makueni)",
      "Kibuye (Kisumu)",
      "Wakulima (Nairobi)",
    ]);
    const kangemi = set.markets.find((m) => m.code === KANGEMI)!;
    expect(kangemi.prices.maize.at(-1)).toEqual({ month: "2026-09", price: 4100 });
    expect(kangemi.prices.maize[0].month).toBe("2025-01");
    for (const m of set.markets) for (const series of Object.values(m.prices)) for (const p of series) expect(p.month >= FROM).toBe(true);
  });

  it("averages several prices for the same market, commodity and month", () => {
    const row = {
      market_code: "1",
      market_name: "Test",
      commodity_name: "Maize (white, dry)",
      unit: "90 KG",
      price_type: "Wholesale",
      currency_code: "KES",
      lat: -1,
      lon: 37,
      reference_period_start: "2026-05-15T00:00:00",
    };
    const set = buildMarketSet([{ ...row, price: 4000 }, { ...row, price: 4500 }, { ...row, unit: "KG", price: 50 }], "2026-01");
    expect(set.markets[0].prices.maize).toEqual([{ month: "2026-05", price: 4250 }]);
  });
});

describe("marketView for Gatundu", () => {
  it("picks Kangemi in Nairobi, the nearest market with recent prices", async () => {
    const set = await fixtureSet();
    for (const at of [GATUNDU_NORTH, GATUNDU_SOUTH]) {
      const view = marketView(set, at, NOW)!;
      expect(view.market.name).toBe("Kangemi (Nairobi)");
      expect(view.isNearest).toBe(true);
    }
    expect(marketView(set, GATUNDU_SOUTH, NOW)!.market.distanceKm).toBe(35);
  });

  it("leaves out markets without a price in the last 12 months (Wakulima stopped in June 2025)", async () => {
    const view = marketView(await fixtureSet(), GATUNDU_NORTH, NOW)!;
    expect(view.options.map((o) => o.name)).not.toContain("Wakulima (Nairobi)");
    expect(view.options).toHaveLength(4);
    expect(view.options.map((o) => o.distanceKm)).toEqual([...view.options.map((o) => o.distanceKm)].sort((a, b) => a - b));
  });

  it("shows each card's latest price and the change from the previous month with a price", async () => {
    const view = marketView(await fixtureSet(), GATUNDU_NORTH, NOW)!;
    const card = Object.fromEntries(view.cards.map((c) => [c.key, c]));
    expect(card.maize.latest).toEqual({ month: "2026-09", price: 4100 });
    expect(card.maize.change).toEqual({ pct: 7.1, direction: "up", vs: "2026-08" });
    expect(changeText(card.maize)).toBe("7.1% higher than August");
    expect(priceText(card.maize.latest!.price)).toBe("KES 4,100");
    // Tomatoes: July 2026 against March 2026, four months earlier (no prices in between).
    expect(card.tomatoes.latest).toEqual({ month: "2026-07", price: 2880 });
    expect(card.tomatoes.change).toMatchObject({ direction: "down", vs: "2026-03" });
    expect(changeText(card.tomatoes)).toBe("7.4% lower than March");
    expect(card.potatoes.change).toMatchObject({ pct: 25, direction: "up" });
  });

  it("draws 8 months up to the latest price, with gaps where WFP has none", async () => {
    const view = marketView(await fixtureSet(), GATUNDU_NORTH, NOW)!;
    const maize = view.cards.find((c) => c.key === "maize")!;
    expect(maize.spark.map((p) => p.month)).toEqual(["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"]);
    expect(maize.spark.map((p) => p.price)).toEqual([4599.9, 4500, null, null, null, 4300.2, 3829.8, 4100]);
  });

  it("compares maize per kg at the markets with a price within 2 months of the newest, dearest first", async () => {
    const view = marketView(await fixtureSet(), GATUNDU_NORTH, NOW)!;
    const { rows } = view.comparison;
    expect(view.comparison.commodity).toBe("maize");
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.map((r) => r.name)).not.toContain("Kathonzweni (Makueni)"); // last maize price May 2026
    expect(rows.find((r) => r.code === KANGEMI)).toMatchObject({ perKg: 46, bagPrice: 4100, chosen: true });
    expect(rows.map((r) => r.perKg)).toEqual([...rows.map((r) => r.perKg)].sort((a, b) => b - a));
    const newest = rows.map((r) => r.month).sort().at(-1)!;
    for (const r of rows) expect(monthsBetween(r.month, newest)).toBeLessThanOrEqual(2);
    expect(comparisonCaption(view)).toMatch(/^Maize is cheapest in .+ and dearest in .+\./);
  });

  it("uses the market chosen in the URL, and ignores codes that are not on the list", async () => {
    const set = await fixtureSet();
    const chosen = marketView(set, GATUNDU_NORTH, NOW, KIBUYE)!;
    expect(chosen.market.name).toBe("Kibuye (Kisumu)");
    expect(chosen.isNearest).toBe(false);
    expect(chosen.comparison.rows.find((r) => r.chosen)?.code).toBe(KIBUYE);
    expect(marketView(set, GATUNDU_NORTH, NOW, "5698")!.market.code).toBe(KANGEMI); // Wakulima: no recent prices
  });

  it("is null when no market has a recent price", async () => {
    expect(marketView(await fixtureSet(), GATUNDU_NORTH, new Date("2028-06-01T00:00:00Z"))).toBeNull();
  });
});

describe("price cards", () => {
  const points = (...p: [string, number][]) => p.map(([month, price]) => ({ month, price }));

  it("shows no arrow when the earlier price is more than 6 months older", () => {
    const card = priceCard("beans", points(["2025-12", 9000], ["2026-07", 9500]), "2026-12");
    expect(card.change).toBeNull();
    expect(changeText(card)).toBe("No earlier price to compare with");
  });

  it("calls changes under half a percent about the same, and names the year when it differs", () => {
    const card = priceCard("beans", points(["2025-12", 10000], ["2026-01", 10030]), "2026-03");
    expect(card.change).toMatchObject({ direction: "same", pct: 0.3 });
    expect(changeText(card)).toBe("About the same as December 2025");
  });

  it("has no price when the latest is 12 or more months old", () => {
    const card = priceCard("maize", points(["2025-12", 4000]), "2026-12");
    expect(card.latest).toBeNull();
    expect(changeText(card)).toBe("No price in the last 12 months");
  });
});

describe("months and distance", () => {
  it("counts calendar months in Nairobi time", () => {
    expect(monthOf(new Date("2026-11-30T21:30:00Z"))).toBe("2026-12");
    expect(addMonths("2026-12", -23)).toBe("2025-01");
    expect(monthsBetween("2025-11", "2026-02")).toBe(3);
    expect(monthName("2026-08", "2026-09")).toBe("August");
    expect(monthName("2025-12", "2026-01")).toBe("December 2025");
  });

  it("measures great-circle distance", () => {
    expect(Math.round(distanceKm({ lat: -1.0, lon: 36.9 }, { lat: -1.27, lon: 36.74 }))).toBe(35);
  });
});

describe("getMarketSet", () => {
  const deps = (over: Partial<MarketDeps>): Partial<MarketDeps> => ({
    read: vi.fn(async () => null),
    write: vi.fn(async () => {}),
    fetchRows: vi.fn(async (from: string) => wholesalePrices(from, { appId: "x", fetchImpl: fixtureFetch })),
    now: () => NOW,
    ...over,
  });

  it("answers from one Firestore read while the copy is less than a day old", async () => {
    const set = await fixtureSet();
    const d = deps({ read: vi.fn(async () => ({ data: set, fetchedAt: new Date(NOW.getTime() - 5 * HOUR), ageMs: 5 * HOUR })) });
    const result = await getMarketSet(d);
    expect(result?.source).toBe("cache");
    expect(d.read).toHaveBeenCalledTimes(1);
    expect(d.fetchRows).not.toHaveBeenCalled();
  });

  it("refreshes a day-old copy from HDX, asking for the last 24 months, and saves it", async () => {
    const set = await fixtureSet();
    const d = deps({ read: vi.fn(async () => ({ data: set, fetchedAt: new Date(0), ageMs: MARKET_MAX_AGE_MS + 1 })) });
    const result = await getMarketSet(d);
    expect(result?.source).toBe("upstream");
    expect(d.fetchRows).toHaveBeenCalledWith("2025-01");
    expect(d.write).toHaveBeenCalledTimes(1);
  });

  it("shows the older copy when HDX fails, and nothing when there is none", async () => {
    const set = await fixtureSet();
    const failing = vi.fn(async () => {
      throw new Error("HDX down");
    });
    const old = { data: set, fetchedAt: new Date(NOW.getTime() - 3 * 24 * HOUR), ageMs: 3 * 24 * HOUR };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await getMarketSet(deps({ read: vi.fn(async () => old), fetchRows: failing })))?.source).toBe("stale");
    expect(await getMarketSet(deps({ fetchRows: failing }))).toBeNull();
    errors.mockRestore();
  });
});
