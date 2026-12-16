import { describe, expect, it } from "vitest";
import {
  CROP_KEYS,
  STAGE_KEYS,
  crops,
  isCropKey,
  isStageKey,
  kcFor,
  seasonLengthDays,
  stageAt,
  stageWeeks,
} from "@/lib/advice/crops";
import { strings } from "@/lib/strings";

describe("crop table", () => {
  it("holds the spec 2.6 crop coefficients", () => {
    expect(STAGE_KEYS.map((s) => kcFor("maize", s))).toEqual([0.3, 0.7, 1.2, 0.6]);
    expect(STAGE_KEYS.map((s) => kcFor("beans", s))).toEqual([0.4, 0.75, 1.15, 0.35]);
    expect(STAGE_KEYS.map((s) => kcFor("tomatoes", s))).toEqual([0.6, 0.85, 1.15, 0.8]);
    expect(STAGE_KEYS.map((s) => kcFor("kale", s))).toEqual([0.7, 0.85, 1.05, 0.95]);
    expect(STAGE_KEYS.map((s) => kcFor("potatoes", s))).toEqual([0.5, 0.8, 1.15, 0.75]);
    expect(STAGE_KEYS.map((s) => kcFor("any", s))).toEqual([1, 1, 1, 1]);
  });

  it("gives every crop a name, spray note and disease note", () => {
    for (const c of CROP_KEYS) {
      expect(crops[c].key).toBe(c);
      expect(strings.crops.names[c]).toBeTruthy();
      expect(strings.crops.sprayNotes[c]).toBeTruthy();
      expect(strings.crops.diseaseNotes[c]).toBeTruthy();
    }
    for (const s of STAGE_KEYS) expect(strings.crops.stages[s]).toBeTruthy();
  });

  it("knows season lengths", () => {
    expect(seasonLengthDays("maize")).toBe(180);
    expect(seasonLengthDays("beans")).toBe(110);
    expect(seasonLengthDays("any")).toBeNull();
  });

  it("validates keys", () => {
    expect(isCropKey("maize")).toBe(true);
    expect(isCropKey("cassava")).toBe(false);
    expect(isCropKey(undefined)).toBe(false);
    expect(isStageKey("flowering")).toBe(true);
    expect(isStageKey("Flowering")).toBe(false);
  });
});

describe("stageAt", () => {
  it.each([
    ["maize", 0, "planted"],
    ["maize", 29, "planted"],
    ["maize", 30, "growing"],
    ["maize", 79, "growing"],
    ["maize", 80, "flowering"],
    ["maize", 139, "flowering"],
    ["maize", 140, "harvest"],
    ["maize", 400, "harvest"],
    ["beans", 19, "planted"],
    ["beans", 20, "growing"],
    ["beans", 50, "flowering"],
    ["beans", 90, "harvest"],
    ["kale", 45, "flowering"],
    ["any", 100, "growing"],
  ] as const)("%s on day %i is %s", (crop, day, stage) => {
    expect(stageAt(crop, day)).toBe(stage);
  });

  it("rejects negative days", () => {
    expect(() => stageAt("maize", -1)).toThrow(RangeError);
  });
});

describe("stageWeeks", () => {
  it("turns stage lengths into week ranges", () => {
    expect(stageWeeks("maize", "planted")).toEqual({ from: 0, to: 4 });
    expect(stageWeeks("maize", "growing")).toEqual({ from: 4, to: 11 });
    expect(stageWeeks("beans", "harvest")).toEqual({ from: 13, to: 16 });
    expect(stageWeeks("any", "growing")).toBeNull();
  });
});
