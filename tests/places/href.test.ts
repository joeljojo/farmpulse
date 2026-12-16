// Area URLs across the tabs (FP-4.x): the tab bar keeps the area, the cell and the page choices.
import { describe, expect, it } from "vitest";
import { areaHref, mapChoice, marketChoice, pageChoice, tabHref } from "@/lib/places/href";

const AREA = { countySlug: "kiambu", subcountySlug: "gatundu-north", lat: -0.9, lon: 36.8 };

describe("areaHref", () => {
  it("leaves out the default choices", () => {
    expect(areaHref("season", AREA, { crop: "maize", stage: "growing", days: "7", view: "map" })).toBe(
      "/season/kiambu/gatundu-north?lat=-0.9&lon=36.8",
    );
  });

  it("drops the stage for any crop", () => {
    expect(areaHref("crops", AREA, { crop: "any", stage: "harvest" })).toBe("/crops/kiambu/gatundu-north?lat=-0.9&lon=36.8&crop=any");
  });
});

describe("mapChoice and pageChoice", () => {
  it("falls back to the defaults for unknown values", () => {
    expect(mapChoice({ days: "30", view: "globe" })).toEqual({ days: "7", view: "map" });
    expect(mapChoice({ days: ["16", "7"], view: "grid" })).toEqual({ days: "16", view: "grid" });
    expect(pageChoice({ crop: "rice" })).toEqual({ crop: "maize", stage: "growing", days: "7", view: "map" });
  });
});

describe("tabHref", () => {
  it("keeps the cell and every choice", () => {
    expect(tabHref("advice", "kiambu", "gatundu-north", { lat: "-0.9", lon: "36.8", crop: "kale", days: "16" })).toBe(
      "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8&crop=kale&days=16",
    );
  });

  it("names only the area when the coordinates are missing or not numbers", () => {
    expect(tabHref("map", "kiambu", "gatundu-north", {})).toBe("/map/kiambu/gatundu-north");
    expect(tabHref("map", "kiambu", "gatundu-north", { lat: "x", lon: "36.8", view: "grid" })).toBe(
      "/map/kiambu/gatundu-north?view=grid",
    );
  });
});

describe("marketChoice (FP-5.1)", () => {
  it("keeps a WFP market code and drops anything else", () => {
    expect(marketChoice({ market: "4626" })).toBe("4626");
    expect(marketChoice({ market: "kangemi" })).toBeUndefined();
    expect(areaHref("market", AREA, { market: "5671" })).toBe("/market/kiambu/gatundu-north?lat=-0.9&lon=36.8&market=5671");
    expect(areaHref("market", AREA, { market: "1;drop" })).toBe("/market/kiambu/gatundu-north?lat=-0.9&lon=36.8");
    expect(tabHref("advice", "kiambu", "gatundu-north", { lat: "-0.9", lon: "36.8", market: "5671" })).toBe(
      "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8&market=5671",
    );
  });
});
