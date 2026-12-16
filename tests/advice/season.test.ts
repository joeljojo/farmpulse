import { describe, expect, it } from "vitest";
import { addDays, currentSeason, nextSeason, seasonOnset, type RainDay } from "@/lib/advice/season";

describe("currentSeason", () => {
  it.each([
    ["2026-02-28", null],
    ["2026-03-01", { key: "long", start: "2026-03-01", dayIndex: 0 }],
    ["2026-05-31", { key: "long", start: "2026-03-01", dayIndex: 91 }],
    ["2026-06-01", null],
    ["2026-10-01", { key: "short", start: "2026-10-01", dayIndex: 0 }],
    ["2026-12-16", { key: "short", start: "2026-10-01", dayIndex: 76 }],
    ["2026-12-31", { key: "short", start: "2026-10-01", dayIndex: 91 }],
    ["2027-01-01", null],
  ])("%s", (date, expected) => {
    expect(currentSeason(date)).toEqual(expected);
  });
});

describe("nextSeason", () => {
  it.each([
    ["2026-01-10", { key: "long", start: "2026-03-01" }],
    ["2026-03-01", { key: "short", start: "2026-10-01" }],
    ["2026-07-01", { key: "short", start: "2026-10-01" }],
    ["2026-12-16", { key: "long", start: "2027-03-01" }],
  ])("%s", (date, expected) => {
    expect(nextSeason(date)).toEqual(expected);
  });
});

describe("seasonOnset", () => {
  const days = (start: string, rain: number[]): RainDay[] => rain.map((rainMm, i) => ({ date: addDays(start, i), rainMm }));
  const steady = (n: number) => Array<number>(n).fill(2);

  it("finds an onset before today", () => {
    // Season starts 1 Oct; 24 mm on 10–12 Oct; steady rain after.
    const d = days("2026-10-01", [...steady(9), 8, 8, 8, ...steady(60)]);
    expect(seasonOnset(d, "2026-10-01", "2026-11-01")).toBe("2026-10-10");
  });

  it("does not count an onset after today", () => {
    const d = days("2026-10-01", [...steady(9), 8, 8, 8, ...steady(60)]);
    expect(seasonOnset(d, "2026-10-01", "2026-10-09")).toBeNull();
  });

  it("uses the forecast for the dry-spell check: a false start is not an onset", () => {
    // 24 mm on 10–12 Oct, then 12 dry days in the forecast.
    const d = days("2026-10-01", [...steady(9), 8, 8, 8, ...Array(12).fill(0), ...steady(10)]);
    expect(seasonOnset(d, "2026-10-01", "2026-10-13")).toBeNull();
  });

  it("ignores rain before the season", () => {
    const d = days("2026-09-25", [8, 8, 8, ...steady(60)]);
    expect(seasonOnset(d, "2026-10-01", "2026-11-01")).toBeNull();
  });
});
