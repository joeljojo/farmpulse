// FP-3.3 "Done when": tests for each threshold edge of the warnings (spec 2.6, ADR 0008 §9).
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/advice/season";
import { humidHours, warningsFor, type WarningsInput } from "@/lib/advice/rules/warnings";

const TODAY = "2026-12-14";

type Day = WarningsInput["forecast"][number];
/** 16 mild days: 3 mm of rain, 24/14 °C, gusts 30 km/h, unless changed. */
const forecast = (change: (i: number) => Partial<Day> = () => ({})): Day[] =>
  Array.from({ length: 16 }, (_, i) => ({
    date: addDays(TODAY, i),
    rainMm: 3,
    tempMaxC: 24,
    tempMinC: 14,
    gustMaxKmh: 30,
    ...change(i),
  }));

type Hour = WarningsInput["hours"][number];
/** 7 days of hours: humid (90 %) at 18 °C for `humid[d]` hours on day d, dry (60 %) otherwise. */
const hours = (humid: number[], tempC = 18): Hour[] =>
  Array.from({ length: 7 * 24 }, (_, i) => {
    const d = Math.floor(i / 24);
    const h = i % 24;
    return {
      time: `${addDays(TODAY, d)}T${String(h).padStart(2, "0")}:00`,
      tempC,
      humidityPct: h < (humid[d] ?? 0) ? 90 : 60,
    };
  });

const run = (input: Partial<WarningsInput>) =>
  warningsFor({ forecast: forecast(), hours: hours([]), inSeason: true, ...input });
const keys = (input: Partial<WarningsInput>) => run(input).map((w) => w.key);

describe("no warnings", () => {
  it("mild, steady weather", () => {
    expect(run({})).toEqual([]);
  });
});

describe("heavy rain", () => {
  it.each<[string, Record<number, number | null>, boolean]>([
    ["15 mm in one day", { 2: 15 }, true],
    ["14.9 mm in one day", { 2: 14.9 }, false],
    ["20 mm over two days", { 2: 10, 3: 10 }, true],
    ["19.9 mm over two days", { 2: 10, 3: 9.9 }, false],
    ["two days need rain on both", { 2: 0.9, 3: 14.9 }, false],
    ["day 6 is in range", { 6: 15 }, true],
    ["day 7 is not", { 7: 30 }, false],
    ["missing values", { 2: null, 3: 14 }, false],
  ])("%s", (_name, rain, expected) => {
    // Base rain 0 so only the listed days count.
    const f = forecast((i) => ({ rainMm: i in rain ? rain[i] : 0 }));
    expect(keys({ forecast: f, inSeason: false }).includes("heavyRain")).toBe(expected);
  });

  it("names the days and the amount", () => {
    const f = forecast((i) => ({ rainMm: i === 3 ? 14 : i === 4 ? 6 : 0 }));
    expect(run({ forecast: f, inSeason: false })[0]).toEqual({
      key: "heavyRain",
      from: "2026-12-17",
      to: "2026-12-18",
      values: { mm: 20 },
    });
  });
});

describe("dry spell", () => {
  const dryFrom = (start: number, length: number) =>
    forecast((i) => ({ rainMm: i >= start && i < start + length ? 0.9 : 3 }));

  it.each<[string, Day[], boolean, boolean]>([
    ["10 dry days in a season", dryFrom(4, 10), true, true],
    ["9 dry days", dryFrom(4, 9), true, false],
    ["10 dry days between seasons", dryFrom(4, 10), false, false],
    ["the spell may reach day 16", dryFrom(6, 10), true, true],
  ])("%s", (_name, f, inSeason, expected) => {
    expect(keys({ forecast: f, inSeason }).includes("drySpell")).toBe(expected);
  });

  it("names the start, end and length", () => {
    expect(run({ forecast: dryFrom(4, 11) })[0]).toMatchObject({
      key: "drySpell",
      from: "2026-12-18",
      to: "2026-12-28",
      values: { days: 11 },
    });
  });
});

describe("heat", () => {
  it.each<[string, Record<number, number>, boolean]>([
    ["32 °C on 2 days", { 1: 32, 5: 32 }, true],
    ["32 °C on 1 day", { 1: 34 }, false],
    ["31.9 °C on 2 days", { 1: 31.9, 2: 31.9 }, false],
    ["hot days after day 7 do not count", { 1: 33, 8: 33 }, false],
  ])("%s", (_name, maxC, expected) => {
    expect(keys({ forecast: forecast((i) => ({ tempMaxC: maxC[i] ?? 24 })) }).includes("heat")).toBe(expected);
  });

  it("gives the highest maximum", () => {
    const f = forecast((i) => ({ tempMaxC: i === 1 ? 32.4 : i === 2 ? 33.6 : 24 }));
    expect(run({ forecast: f })[0].values).toEqual({ days: 2, maxC: 34 });
  });
});

describe("cold", () => {
  it.each<[string, number, boolean]>([
    ["6 °C", 6, true],
    ["6.1 °C", 6.1, false],
    ["2 °C", 2, true],
  ])("%s", (_name, minC, expected) => {
    expect(keys({ forecast: forecast((i) => ({ tempMinC: i === 3 ? minC : 14 })) }).includes("cold")).toBe(expected);
  });
});

describe("strong wind", () => {
  it.each<[string, number | null, boolean]>([
    ["gusts of 50 km/h", 50, true],
    ["gusts of 49.9 km/h", 49.9, false],
    ["missing gusts", null, false],
  ])("%s", (_name, gust, expected) => {
    expect(keys({ forecast: forecast((i) => ({ gustMaxKmh: i === 2 ? gust : 30 })) }).includes("strongWind")).toBe(
      expected,
    );
  });
});

describe("fungal disease risk", () => {
  it.each<[string, number[], number, boolean]>([
    ["10 humid hours on 3 days", [10, 0, 10, 0, 10], 18, true],
    ["9 humid hours on 3 days", [9, 9, 9], 18, false],
    ["10 humid hours on 2 days", [10, 10], 18, false],
    ["at 15 °C", [10, 10, 10], 15, true],
    ["at 25 °C", [10, 10, 10], 25, true],
    ["at 14.9 °C", [10, 10, 10], 14.9, false],
    ["at 25.1 °C", [10, 10, 10], 25.1, false],
  ])("%s", (_name, humid, tempC, expected) => {
    expect(keys({ hours: hours(humid, tempC) }).includes("fungal")).toBe(expected);
  });

  it("needs RH of at least 85 %", () => {
    const h = hours([24]).map((x) => ({ ...x, humidityPct: x.humidityPct === 90 ? 84.9 : x.humidityPct }));
    expect(humidHours(h, TODAY)).toBe(0);
    expect(humidHours(hours([24]).map((x) => ({ ...x, humidityPct: 85 })), TODAY)).toBe(24);
  });
});

describe("order", () => {
  it("sorts by severity, then by first day", () => {
    const f = forecast((i) => ({
      rainMm: i === 5 ? 18 : 0,
      tempMaxC: i < 2 ? 33 : 24,
      tempMinC: i === 0 ? 5 : 14,
      gustMaxKmh: i === 6 ? 55 : 30,
    }));
    expect(run({ forecast: f, hours: hours([12, 12, 12]) }).map((w) => w.key)).toEqual([
      "heavyRain",
      "strongWind",
      "heat",
      "drySpell",
      "cold",
      "fungal",
    ]);
  });
});

describe("warning texts", () => {
  it("has a title and advice for every warning", async () => {
    const { rulesConfig } = await import("@/lib/advice/rules.config");
    const { strings } = await import("@/lib/strings");
    const texts = strings.advice.warnings as unknown as Record<string, { title: string; advice: string }>;
    for (const key of rulesConfig.warnings.severity) {
      expect(texts[key]?.title, key).toBeTruthy();
      expect(texts[key]?.advice, key).toBeTruthy();
    }
  });
});
