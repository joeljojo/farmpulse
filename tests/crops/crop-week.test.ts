// FP-4.4 "Done when": the crops page's numbers match the Irrigate rule. Fixture: Gatundu North, 2026-12-16.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildAdvice } from "@/lib/advice/advice";
import { kcFor, STAGE_KEYS } from "@/lib/advice/crops";
import { reasonText } from "@/lib/advice/reason-text";
import { irrigateRule } from "@/lib/advice/rules/irrigate";
import { buildCropWeek, CropsTodayMissingError } from "@/lib/crops/crop-week";
import { cropReason, cropsCaption } from "@/lib/crops/text";
import { forecast } from "@/lib/integrations/open-meteo";
import type { WeatherBundle } from "@/lib/schemas/weather";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/forecast-gatundu-north.json"),
  "utf8",
);
const NOW = new Date("2026-12-16T08:17:00Z");
const TODAY = "2026-12-16";
let bundle: WeatherBundle;

beforeAll(async () => {
  bundle = await forecast({ lat: -0.9, lon: 36.8 }, { fetchImpl: async () => new Response(FIXTURE), now: NOW });
});

/** The bundle with the next 7 days' rain set to `mm` (and the hours dry, so no fungal warning). */
function withRain(mm: number[]): WeatherBundle {
  const t = bundle.daily.findIndex((d) => d.date === TODAY);
  return {
    ...bundle,
    daily: bundle.daily.map((d, i) => (i >= t && i < t + mm.length ? { ...d, rainMm: mm[i - t] } : d)),
    hourly: bundle.hourly.map((h) => ({ ...h, humidityPct: 50 })),
  };
}

describe("buildCropWeek", () => {
  it.each(STAGE_KEYS)("matches the Irrigate rule for every crop at the %s stage", (stage) => {
    const week = buildCropWeek({ bundle, now: NOW, stage });
    const forecastDays = bundle.daily.slice(bundle.daily.findIndex((d) => d.date === TODAY));
    expect(week.crops.map((c) => c.crop)).toEqual(["maize", "beans", "tomatoes", "kale", "potatoes"]);
    for (const row of week.crops) {
      const rule = irrigateRule({ forecast: forecastDays, kc: kcFor(row.crop, stage) });
      expect(row.irrigate).toEqual(rule);
      expect(row.balance.useMm).toBe(rule.values.useMm);
      expect(row.balance.usefulRainMm).toBe(rule.values.rainMm);
      expect(row.balance.gapMm).toBe(rule.values.gapMm);
    }
  });

  it("agrees with the advice page's Irrigate card for the same crop and stage", () => {
    const week = buildCropWeek({ bundle, now: NOW, stage: "flowering" });
    const advice = buildAdvice({ bundle, now: NOW, crop: "beans", stage: "flowering", normals: null, recentRain: null });
    const beans = week.crops.find((c) => c.crop === "beans")!;
    expect(beans.irrigate).toEqual(advice.jobs.irrigate);
    expect(cropReason(beans, TODAY)).toContain(reasonText(advice.jobs.irrigate, TODAY));
  });

  it("raises a good water week to Caution when heavy rain is coming, naming it", () => {
    const week = buildCropWeek({ bundle: withRain([0, 0, 30, 5, 0, 0, 0]), now: NOW, stage: "growing" });
    expect(week.warnings.map((w) => w.key)).toContain("heavyRain");
    for (const row of week.crops) {
      expect(row.irrigate.status).toBe("good");
      expect(row.status).toBe("caution");
      expect(row.raisedBy?.key).toBe("heavyRain");
    }
    const maize = week.crops[0];
    expect(cropReason(maize, TODAY)).toMatch(/^Heavy rain likely .* grey leaf spot .* Not needed\./);
  });

  it("leaves Caution and Avoid from the water balance as they are", () => {
    const week = buildCropWeek({ bundle: withRain([0, 0, 0, 0, 0, 0, 0]), now: NOW, stage: "flowering" });
    for (const row of week.crops) {
      expect(row.raisedBy).toBeNull();
      expect(row.status).toBe(row.irrigate.status);
      expect(row.status).toBe("avoid");
    }
    expect(cropsCaption(week)).toBe("Rain covers the water need of none of the crops this week.");
  });

  it("throws when the forecast does not reach today", () => {
    expect(() => buildCropWeek({ bundle, now: new Date("2027-03-01T08:00:00Z"), stage: "growing" })).toThrow(
      CropsTodayMissingError,
    );
  });
});

describe("cropsCaption", () => {
  it("counts the crops whose need the rain covers", () => {
    // In the fixture's week the rain covers every crop at the growing stage.
    const week = buildCropWeek({ bundle, now: NOW, stage: "growing" });
    expect(cropsCaption(week)).toBe("Rain covers the water need of every crop this week.");
    const dry = (i: number) => i >= 2;
    const mixed = {
      ...week,
      crops: week.crops.map((c, i) => (dry(i) ? { ...c, balance: { ...c.balance, usefulRainMm: 0 } } : c)),
    };
    expect(cropsCaption(mixed)).toBe("Rain covers the water need of 2 of 5 crops this week.");
  });
});
