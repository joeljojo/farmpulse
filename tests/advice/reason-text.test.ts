// The sentences on the advice cards and warning bars: each names the value that triggered it (spec 2.6).
import { describe, expect, it } from "vitest";
import { mmText, reasonText, warningText } from "@/lib/advice/reason-text";
import { dayList, dayName, when } from "@/lib/format/dates";
import { adviceHref, cropChoice } from "@/lib/places/href";

const TODAY = "2026-12-14"; // a Monday

describe("dates in words", () => {
  it.each([
    ["2026-12-14", "today"],
    ["2026-12-15", "tomorrow"],
    ["2026-12-17", "Thursday"],
    ["2026-12-20", "Sunday"],
    ["2026-12-21", "Mon 21 Dec"],
  ])("%s is %s", (date, name) => {
    expect(dayName(date, TODAY)).toBe(name);
  });

  it("names single days and runs", () => {
    expect(when("2026-12-14", "2026-12-14", TODAY)).toBe("today");
    expect(when("2026-12-17", "2026-12-17", TODAY)).toBe("on Thursday");
    expect(when("2026-12-17", "2026-12-18", TODAY)).toBe("Thursday and Friday");
    expect(when("2026-12-18", "2026-12-28", TODAY)).toBe("Friday to Mon 28 Dec");
  });

  it("lists days", () => {
    expect(dayList(["2026-12-14"], TODAY)).toBe("today");
    expect(dayList(["2026-12-14", "2026-12-16"], TODAY)).toBe("today and Wednesday");
    expect(dayList(["2026-12-14", "2026-12-15", "2026-12-16"], TODAY)).toBe("today, tomorrow and Wednesday");
  });
});

describe("mmText", () => {
  it.each([
    [0, "0"],
    [0.24, "0.2"],
    [9.84, "9.8"],
    [24.3, "24"],
    [35.6, "36"],
  ])("%f → %s", (n, s) => expect(mmText(n)).toBe(s));
});

describe("reasonText", () => {
  it("fills in the values", () => {
    expect(reasonText({ status: "good", reasonKey: "irrigate.notNeeded", values: { useMm: 19, rainMm: 24.3, gapMm: 0 } }, TODAY)).toBe(
      "Not needed. About 24 mm of useful rain is expected this week, more than the crop will use (≈ 19 mm).",
    );
    expect(reasonText({ status: "caution", reasonKey: "irrigate.topUp", values: { useMm: 31, rainMm: 24, gapMm: 7 } }, TODAY)).toBe(
      "Top up 7 mm this week. Rain will cover most of the 31 mm the crop will use.",
    );
    expect(reasonText({ status: "caution", reasonKey: "plant.heavyRain", values: { date: "2026-12-17", mm: 22 } }, TODAY)).toBe(
      "Heavy rain (22 mm) is due on Thursday and could wash out seed. Plant before it, or wait until after.",
    );
    expect(reasonText({ status: "avoid", reasonKey: "plant.notStarted", values: { season: "long" } }, TODAY)).toMatch(
      /^The long rains have not started here yet/,
    );
    expect(reasonText({ status: "good", reasonKey: "plant.good", values: { soil: "moist", onsetDate: "2026-10-05" } }, TODAY)).toBe(
      "The rains have started and the soil is moist. No long dry spell is forecast.",
    );
  });

  it("names the best and the worst spraying days", () => {
    const r = reasonText(
      {
        status: "good",
        reasonKey: "spray.good",
        values: { goodDates: ["2026-12-14", "2026-12-15"], cautionDates: [], avoidDates: ["2026-12-16"] },
      },
      TODAY,
    );
    expect(r).toBe("Best: today and tomorrow. Light wind and no rain for 24 hours. Avoid Wednesday.");
  });

  it("starts a sentence with a capital", () => {
    expect(reasonText({ status: "avoid", reasonKey: "harvest.wet", values: { rainyDays: 4 } }, TODAY)).toBe(
      "Rain on 4 of the next 5 days. Delay drying grain in the open.",
    );
  });
});

describe("warningText", () => {
  it("matches the mockup's heavy-rain bar", () => {
    expect(warningText({ key: "heavyRain", from: "2026-12-17", to: "2026-12-18", values: { mm: 20 } }, TODAY)).toEqual({
      title: "Heavy rain likely Thursday and Friday (about 20 mm).",
      advice: "Clear drainage channels and don’t apply fertiliser before the rain.",
    });
  });

  it("starts with a capital when the day comes first", () => {
    expect(warningText({ key: "strongWind", from: TODAY, to: TODAY, values: { gustKmh: 55 } }, TODAY).title).toBe(
      "Strong gusts up to 55 km/h today.",
    );
  });
});

describe("crop and stage in the URL", () => {
  const area = { countySlug: "kiambu", subcountySlug: "gatundu-north", lat: -0.9, lon: 36.8 };

  it("leaves the defaults out", () => {
    expect(adviceHref(area)).toBe("/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8");
    expect(adviceHref(area, { crop: "maize", stage: "growing" })).toBe("/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8");
    expect(adviceHref(area, { crop: "beans", stage: "flowering" })).toBe(
      "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8&crop=beans&stage=flowering",
    );
    expect(adviceHref(area, { crop: "any", stage: "flowering" })).toBe("/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8&crop=any");
  });

  it("reads the choice back, ignoring unknown values", () => {
    expect(cropChoice({ crop: "kale", stage: "harvest" })).toEqual({ crop: "kale", stage: "harvest" });
    expect(cropChoice({ crop: ["beans", "kale"] })).toEqual({ crop: "beans", stage: "growing" });
    expect(cropChoice({ crop: "cassava", stage: "ripe" })).toEqual({ crop: "maize", stage: "growing" });
  });
});
