// FP-1.2 "Done when": unit tests for 6 known points (Gatundu, Kitale, Kisumu, Lodwar, Makueni, Mombasa).
import { describe, expect, it } from "vitest";
import { cellId, roundToGrid } from "@/lib/advice/grid";
import { locate } from "@/lib/advice/locate";

describe("roundToGrid / cellId", () => {
  it("snaps to 0.1° without binary noise or -0", () => {
    expect(roundToGrid(36.9123)).toBe(36.9);
    expect(roundToGrid(-1.0144)).toBe(-1);
    expect(roundToGrid(-0.04)).toBe(0);
    expect(Object.is(roundToGrid(-0.04), 0)).toBe(true);
    expect(roundToGrid(0.3 * 3)).toBe(0.9);
    expect(roundToGrid(-0.95)).toBe(-0.9); // halves round up (toward +∞), like Math.round
  });

  it("formats the cell id as lat_lon with one decimal each", () => {
    expect(cellId(-1.0144, 36.9065)).toBe("-1.0_36.9");
    expect(cellId(-0.04, 37)).toBe("0.0_37.0");
    expect(cellId(3.119, 35.597)).toBe("3.1_35.6");
  });

  it("rejects values that are not numbers", () => {
    expect(() => roundToGrid(Number.NaN)).toThrow(RangeError);
    expect(() => roundToGrid(Infinity)).toThrow(RangeError);
  });
});

describe("locate: six known towns", () => {
  // Town coordinates (Open-Meteo geocoding / GeoNames), deliberately unrounded: locate rounds them to 0.1°.
  // Rounding can move a town centre into the neighbouring sub-county: Kisumu city (-0.09, 34.77) becomes
  // -0.1, 34.8 in Kisumu East, and Mombasa Old Town (-4.04, 39.67) becomes -4.0, 39.7 in Kisauni.
  const towns = [
    { town: "Gatundu", lat: -1.01443, lon: 36.90651, county: "kiambu", subcounty: "gatundu-south", cell: "-1.0_36.9" },
    { town: "Kitale", lat: 1.01572, lon: 35.00622, county: "trans-nzoia", subcounty: "saboti", cell: "1.0_35.0" },
    { town: "Kisumu", lat: -0.0917, lon: 34.768, county: "kisumu", subcounty: "kisumu-east", cell: "-0.1_34.8" },
    { town: "Lodwar", lat: 3.1191, lon: 35.5973, county: "turkana", subcounty: "turkana-central", cell: "3.1_35.6" },
    { town: "Makueni (Wote)", lat: -1.7808, lon: 37.6288, county: "makueni", subcounty: "makueni", cell: "-1.8_37.6" },
    { town: "Mombasa", lat: -4.0435, lon: 39.6682, county: "mombasa", subcounty: "kisauni", cell: "-4.0_39.7" },
  ];

  it.each(towns)("$town → $county / $subcounty", async ({ lat, lon, county, subcounty, cell }) => {
    const loc = await locate(lat, lon);
    expect(loc).not.toBeNull();
    expect(loc?.cellId).toBe(cell);
    expect(loc?.county.slug).toBe(county);
    expect(loc?.subcounty.slug).toBe(subcounty);
  });

  it("returns names and pcodes as well as slugs (ADR 0005 example point for Gatundu North)", async () => {
    expect(await locate(-0.9, 36.8)).toEqual({
      lat: -0.9,
      lon: 36.8,
      cellId: "-0.9_36.8",
      county: { pcode: "KEN.022", name: "Kiambu", slug: "kiambu" },
      subcounty: { pcode: "KEN.022.002", name: "Gatundu North", slug: "gatundu-north" },
      match: "inside",
    });
  });
});

describe("locate: points outside the polygons", () => {
  it("gives a coastal cell that rounds into the sea the nearest sub-county", async () => {
    const loc = await locate(-4.66, 39.4); // rounds to -4.7, 39.4: Indian Ocean, a few km off Kwale's coast
    expect(loc?.match).toBe("nearest");
    expect(loc?.county.slug).toBe("kwale");
  });

  it("treats the Ilemi Triangle as Kenya and uses the nearest Turkana sub-county", async () => {
    const loc = await locate(4.8, 34.9); // near Kibish
    expect(loc?.match).toBe("nearest");
    expect(loc?.county.slug).toBe("turkana");
  });

  it.each([
    { place: "Kampala, Uganda", lat: 0.3476, lon: 32.5825 },
    { place: "Moshi, Tanzania", lat: -3.3349, lon: 37.3404 },
    { place: "Addis Ababa, Ethiopia", lat: 9.03, lon: 38.74 },
    { place: "London", lat: 51.5, lon: -0.12 },
  ])("returns null for $place", async ({ lat, lon }) => {
    expect(await locate(lat, lon)).toBeNull();
  });

  it("rejects impossible coordinates", async () => {
    await expect(locate(95, 36.9)).rejects.toThrow();
    await expect(locate(-1, Number.NaN)).rejects.toThrow();
  });
});
