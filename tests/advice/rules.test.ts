// FP-3.2 "Done when": table-driven tests covering every branch of the job rules (spec 2.6, ADR 0008).
import { describe, expect, it } from "vitest";
import { addDays, type RainDay } from "@/lib/advice/season";
import { fertiliseRule } from "@/lib/advice/rules/fertilise";
import { harvestRule } from "@/lib/advice/rules/harvest";
import { irrigateRule, waterBalance } from "@/lib/advice/rules/irrigate";
import { plantRule, type PlantInput } from "@/lib/advice/rules/plant";
import { sprayRule } from "@/lib/advice/rules/spray";
import type { WeatherHour } from "@/lib/schemas/weather";

const TODAY = "2026-12-14";

/** Daily rain from today: rain[i] mm on day i. */
const rainDays = (rain: (number | null)[]): RainDay[] => rain.map((rainMm, i) => ({ date: addDays(TODAY, i), rainMm }));

/** 16 days with 3 mm a day: no dry day and no heavy day. */
const showery = (): (number | null)[] => Array<number | null>(16).fill(3);
const withDays = (changes: Record<number, number | null>) => {
  const rain = showery();
  for (const [i, mm] of Object.entries(changes)) rain[Number(i)] = mm;
  return rain;
};
const dryRun = (from: number, length: number) =>
  Object.fromEntries(Array.from({ length }, (_, k) => [from + k, 0])) as Record<number, number>;

const started = { key: "short", onsetDate: "2026-10-20", onsetKnown: true } as const;

describe("plant", () => {
  const base: PlantInput = { season: started, nextSeason: "long", soil: "moist", forecast: rainDays(showery()) };

  it.each<[string, Partial<PlantInput>, string, string]>([
    ["between seasons", { season: null }, "avoid", "plant.outOfSeason"],
    ["season not started", { season: { key: "short", onsetDate: null, onsetKnown: true } }, "avoid", "plant.notStarted"],
    ["season rain not known", { season: { key: "short", onsetDate: null, onsetKnown: false } }, "caution", "plant.seasonUnknown"],
    [
      "a dry spell outranks unknown season rain",
      { season: { key: "short", onsetDate: null, onsetKnown: false }, forecast: rainDays(withDays(dryRun(3, 10))) },
      "avoid",
      "plant.drySpell",
    ],
    ["10-day dry spell", { forecast: rainDays(withDays(dryRun(3, 10))) }, "avoid", "plant.drySpell"],
    ["dry spell outranks heavy rain", { forecast: rainDays(withDays({ 0: 30, ...dryRun(3, 12) })) }, "avoid", "plant.drySpell"],
    ["9-day dry gap", { forecast: rainDays(withDays(dryRun(3, 9))) }, "caution", "plant.dryGap"],
    ["5-day dry gap", { forecast: rainDays(withDays(dryRun(3, 5))) }, "caution", "plant.dryGap"],
    ["4-day dry gap is fine", { forecast: rainDays(withDays(dryRun(3, 4))) }, "good", "plant.good"],
    ["15 mm on day 3", { forecast: rainDays(withDays({ 3: 15 })) }, "caution", "plant.heavyRain"],
    ["14.9 mm today", { forecast: rainDays(withDays({ 0: 14.9 })) }, "good", "plant.good"],
    ["15 mm on day 4 is too far", { forecast: rainDays(withDays({ 4: 15 })) }, "good", "plant.good"],
    ["dry soil", { soil: "dry" }, "caution", "plant.soilDry"],
    ["soil not known yet", { soil: null }, "caution", "plant.soilUnknown"],
    ["moist soil", {}, "good", "plant.good"],
    ["wet soil", { soil: "wet" }, "good", "plant.good"],
    ["a dry spell after day 16 is ignored", { forecast: rainDays([...showery(), ...Array(12).fill(0)]) }, "good", "plant.good"],
  ])("%s", (_name, change, status, reasonKey) => {
    expect(plantRule({ ...base, ...change })).toMatchObject({ status, reasonKey });
  });

  it("names the heavy day and the dry-gap length", () => {
    expect(plantRule({ ...base, forecast: rainDays(withDays({ 2: 22 })) }).values).toEqual({ date: "2026-12-16", mm: 22 });
    expect(plantRule({ ...base, forecast: rainDays(withDays(dryRun(3, 7))) }).values).toEqual({ days: 7 });
  });
});

describe("irrigate", () => {
  /** Seven days with ET₀ 4 mm a day: maize "growing" (Kc 0.7) uses 19.6 mm. */
  const week = (rain: (number | null)[], et0: number | null = 4) => rain.map((rainMm) => ({ et0Mm: et0, rainMm }));

  it.each<[string, (number | null)[], number, string, string, number]>([
    // useful rain = 0.8 × days ≥ 2 mm
    ["rain covers use", [25, 0, 0, 0, 0, 0, 0], 0.7, "good", "irrigate.notNeeded", 0],
    ["exactly 100 %", [24.5, 0, 0, 0, 0, 0, 0], 0.7, "good", "irrigate.notNeeded", 0],
    ["99 %: top up", [24.25, 0, 0, 0, 0, 0, 0], 0.7, "caution", "irrigate.topUp", 0.2],
    ["exactly 50 %", [12.25, 0, 0, 0, 0, 0, 0], 0.7, "caution", "irrigate.topUp", 9.8],
    ["below 50 %: irrigate", [12, 0, 0, 0, 0, 0, 0], 0.7, "avoid", "irrigate.irrigate", 10],
    ["showers under 2 mm are not useful", [1.9, 1.9, 1.9, 1.9, 1.9, 1.9, 1.9], 0.7, "avoid", "irrigate.irrigate", 19.6],
    ["no rain, any crop (Kc 1.0)", [0, 0, 0, 0, 0, 0, 0], 1, "avoid", "irrigate.irrigate", 28],
    ["only the first 7 days count", [0, 0, 0, 0, 0, 0, 0, 50], 0.7, "avoid", "irrigate.irrigate", 19.6],
  ])("%s", (_name, rain, kc, status, reasonKey, gapMm) => {
    const r = irrigateRule({ forecast: week(rain), kc });
    expect(r).toMatchObject({ status, reasonKey });
    expect(r.values.gapMm).toBe(gapMm);
  });

  it("leaves out days with missing values", () => {
    expect(waterBalance([{ et0Mm: null, rainMm: 10 }, { et0Mm: 5, rainMm: null }], 1)).toEqual({
      useMm: 5,
      usefulRainMm: 8,
      gapMm: 0,
      rainMm: 10,
    });
  });
});

describe("spray", () => {
  /** 4 days of hours from today 00:00, calm (8 km/h) and dry unless changed. */
  const hours = (change: (h: WeatherHour, day: number, hour: number) => Partial<WeatherHour> = () => ({})) =>
    Array.from({ length: 96 }, (_, i): WeatherHour => {
      const day = Math.floor(i / 24);
      const hour = i % 24;
      const h: WeatherHour = {
        time: `${addDays(TODAY, day)}T${String(hour).padStart(2, "0")}:00`,
        tempC: 20,
        humidityPct: 60,
        rainMm: 0,
        windKmh: 8,
        soilMoisture0to28: 0.35,
      };
      return { ...h, ...change(h, day, hour) };
    });
  const now = `${TODAY}T07:30`;
  /** Rain from 14:00 to 15:00 every day: every window has rain within 24 h. */
  const dailyShower = (_h: WeatherHour, _d: number, hour: number) => (hour === 14 ? { rainMm: 2 } : {});

  it.each<[string, WeatherHour[], string, string]>([
    ["calm and dry", hours(), "good", "spray.good"],
    ["14.9 km/h is calm", hours(() => ({ windKmh: 14.9 })), "good", "spray.good"],
    ["15 km/h is windy", hours(() => ({ windKmh: 15 })), "caution", "spray.windy"],
    ["20 km/h is still windy", hours(() => ({ windKmh: 20 })), "caution", "spray.windy"],
    ["20.1 km/h is too windy", hours(() => ({ windKmh: 20.1 })), "avoid", "spray.avoid"],
    ["calm but a shower every day", hours(dailyShower), "caution", "spray.showery"],
    ["0.9 mm in 24 h counts as no rain", hours((_h, _d, hour) => (hour === 14 ? { rainMm: 0.9 } : {})), "good", "spray.good"],
    ["rain every hour", hours(() => ({ rainMm: 1 })), "avoid", "spray.avoid"],
    ["calm only at night", hours((_h, _d, hour) => (hour >= 6 && hour < 18 ? { windKmh: 25 } : {})), "avoid", "spray.avoid"],
    [
      "the only calm hours have already passed",
      hours((_h, day, hour) => (day === 0 && hour === 6 ? {} : { windKmh: 25 })),
      "avoid",
      "spray.avoid",
    ],
    ["calm only on day 3 is too late", hours((_h, day) => (day === 3 ? {} : { windKmh: 25 })), "avoid", "spray.avoid"],
    ["missing wind", hours(() => ({ windKmh: null })), "avoid", "spray.avoid"],
  ])("%s", (_name, h, status, reasonKey) => {
    expect(sprayRule({ hours: h, now })).toMatchObject({ status, reasonKey });
  });

  it("lists the good and the avoid days", () => {
    const r = sprayRule({ hours: hours((_h, day) => (day === 1 ? { windKmh: 30 } : {})), now });
    expect(r.values).toEqual({
      goodDates: ["2026-12-14", "2026-12-16"],
      cautionDates: [],
      avoidDates: ["2026-12-15"],
    });
  });
});

describe("harvest & dry", () => {
  it.each<[string, (number | null)[], string, string]>([
    ["5 dry days", [0, 0, 0, 0, 0], "good", "harvest.good"],
    ["3 dry days in a row", [5, 0, 0.9, 0, 5], "good", "harvest.good"],
    ["2 dry days in a row", [5, 0, 0, 5, 5], "caution", "harvest.twoDry"],
    ["3 dry days, never 2 in a row", [0, 5, 0, 5, 0], "avoid", "harvest.wet"],
    ["rain every day", [3, 3, 3, 3, 3], "avoid", "harvest.wet"],
    ["missing days break a run", [0, 0, null, 0, 5], "caution", "harvest.twoDry"],
    ["a dry run after day 5 is ignored", [5, 5, 5, 5, 0, 0, 0], "avoid", "harvest.wet"],
  ])("%s", (_name, rain, status, reasonKey) => {
    expect(harvestRule({ forecast: rainDays(rain) })).toMatchObject({ status, reasonKey });
  });

  it("counts dry and rainy days", () => {
    expect(harvestRule({ forecast: rainDays([5, 0, 0, 5, null]) }).values).toEqual({
      days: 5,
      dryDays: 2,
      rainyDays: 2,
      longestDryRun: 2,
    });
  });
});

describe("fertilise", () => {
  /** Hourly rain from now: mm spread over the first hours. */
  const rain = (mm: number, startHour = 9) =>
    Array.from({ length: 72 }, (_, i) => ({
      time: `${addDays(TODAY, Math.floor(i / 24))}T${String(i % 24).padStart(2, "0")}:00`,
      rainMm: i === startHour ? mm : 0,
    }));
  const now = `${TODAY}T08:45`;

  it.each<[string, ReturnType<typeof rain>, "dry" | "moist" | "wet" | null, string, string]>([
    ["20 mm in 48 h", rain(20), "moist", "avoid", "fertilise.heavyRain"],
    ["19.9 mm is light rain", rain(19.9), "moist", "caution", "fertilise.lightRain"],
    ["1 mm is light rain", rain(1), "moist", "caution", "fertilise.lightRain"],
    ["0.9 mm and moist soil", rain(0.9), "moist", "good", "fertilise.good"],
    ["heavy rain after 48 h is ignored", rain(30, 8 + 48), "moist", "good", "fertilise.good"],
    ["rain before now is ignored", rain(30, 7), "moist", "good", "fertilise.good"],
    ["dry soil", rain(0), "dry", "caution", "fertilise.soilDry"],
    ["wet soil", rain(0), "wet", "caution", "fertilise.soilWet"],
    ["soil not known", rain(0), null, "caution", "fertilise.soilUnknown"],
  ])("%s", (_name, hours, soil, status, reasonKey) => {
    expect(fertiliseRule({ hours, now, soil })).toMatchObject({ status, reasonKey });
  });
});

describe("reason texts", () => {
  it("has a text for every reason key", async () => {
    const { strings } = await import("@/lib/strings");
    const keys = [
      ...["outOfSeason", "notStarted", "seasonUnknown", "drySpell", "heavyRain", "dryGap", "soilDry", "soilUnknown", "good"].map((k) => `plant.${k}`),
      ...["notNeeded", "topUp", "irrigate"].map((k) => `irrigate.${k}`),
      ...["good", "windy", "showery", "avoid"].map((k) => `spray.${k}`),
      ...["good", "twoDry", "wet"].map((k) => `harvest.${k}`),
      ...["heavyRain", "lightRain", "soilDry", "soilWet", "soilUnknown", "good"].map((k) => `fertilise.${k}`),
    ];
    const reasons = strings.advice.reasons as Record<string, Record<string, string>>;
    for (const key of keys) {
      const [job, reason] = key.split(".");
      expect(reasons[job]?.[reason], key).toBeTruthy();
    }
  });
});
