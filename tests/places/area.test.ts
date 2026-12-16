// FP-1.5: the advice URL decides the area (path) and weather cell (lat/lon).
import { describe, expect, it } from "vitest";
import { locate } from "@/lib/advice/locate";
import { allAreaParams, resolveArea } from "@/lib/places/area";
import { parseLastArea } from "@/lib/places/last-area";
import { POPULAR_TOWNS, popularAreaParams, popularAreas } from "@/lib/places/popular";

describe("resolveArea", () => {
  it("shows the area and cell from a canonical URL (ADR 0005 example)", async () => {
    expect(await resolveArea("kiambu", "gatundu-north", { lat: "-0.9", lon: "36.8" })).toEqual({
      kind: "ok",
      area: {
        county: { name: "Kiambu", slug: "kiambu" },
        subcounty: { name: "Gatundu North", slug: "gatundu-north" },
        lat: -0.9,
        lon: 36.8,
      },
    });
  });

  it("keeps the named sub-county when the cell is a neighbour in the same county", async () => {
    // A town picked in search can sit in the next cell; the name in the path wins.
    const r = await resolveArea("kiambu", "gatundu-north", { lat: "-1.0", lon: "36.9" });
    expect(r).toMatchObject({ kind: "ok", area: { subcounty: { slug: "gatundu-north" }, lat: -1, lon: 36.9 } });
  });

  it("redirects finer coordinates to the rounded URL", async () => {
    expect(await resolveArea("kiambu", "gatundu-north", { lat: "-0.97", lon: "36.9" })).toEqual({
      kind: "redirect",
      href: "/advice/kiambu/gatundu-north?lat=-1.0&lon=36.9",
    });
    expect(await resolveArea("kiambu", "gatundu-north", { lat: "-0.90", lon: "36.80" })).toEqual({
      kind: "redirect",
      href: "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8",
    });
  });

  it("keeps the crop and stage on a redirect (FP-3.5)", async () => {
    expect(
      await resolveArea("kiambu", "gatundu-north", { lat: "-0.90", lon: "36.80", crop: "kale", stage: "harvest" }),
    ).toEqual({ kind: "redirect", href: "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8&crop=kale&stage=harvest" });
    expect(await resolveArea("kiambu", "gatundu-north", { crop: "beans" })).toEqual({
      kind: "redirect",
      href: "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8&crop=beans",
    });
  });

  it("redirects on the same tab and keeps the map's choices (FP-4.x)", async () => {
    expect(await resolveArea("kiambu", "gatundu-north", { lat: "-0.97", lon: "36.9" }, "forecast")).toEqual({
      kind: "redirect",
      href: "/forecast/kiambu/gatundu-north?lat=-1.0&lon=36.9",
    });
    expect(await resolveArea("kiambu", "gatundu-north", { days: "16", view: "table", crop: "beans" }, "map")).toEqual({
      kind: "redirect",
      href: "/map/kiambu/gatundu-north?lat=-0.9&lon=36.8&crop=beans&days=16&view=table",
    });
  });

  it.each([
    ["missing", {}],
    ["invalid", { lat: "abc", lon: "36.8" }],
    ["outside Kenya", { lat: "51.5", lon: "-0.1" }],
    ["in another county", { lat: "-4.0", lon: "39.7" }],
  ])("sends %s coordinates to the sub-county's own cell", async (_label, search) => {
    expect(await resolveArea("kiambu", "gatundu-north", search)).toEqual({
      kind: "redirect",
      href: "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8",
    });
  });

  it("takes the first value when a parameter repeats", async () => {
    expect(await resolveArea("kiambu", "gatundu-north", { lat: ["-0.9", "5"], lon: "36.8" })).toMatchObject({ kind: "ok" });
  });

  it("does not know made-up or mismatched paths", async () => {
    expect(await resolveArea("kiambu", "atlantis", { lat: "-0.9", lon: "36.8" })).toEqual({ kind: "notFound" });
    expect(await resolveArea("nairobi", "gatundu-north", { lat: "-0.9", lon: "36.8" })).toEqual({ kind: "notFound" });
  });

  it("lists all 290 sub-county paths for prerendering", async () => {
    const params = await allAreaParams();
    expect(params).toHaveLength(290);
    expect(params).toContainEqual({ county: "kiambu", subcounty: "gatundu-north" });
  });
});

describe("popular areas", () => {
  it("lists each popular area's path once, for the other tabs' prerendering", async () => {
    const params = await popularAreaParams();
    expect(params.length).toBeGreaterThan(0);
    expect(params.length).toBeLessThanOrEqual(POPULAR_TOWNS.length);
    expect(new Set(params.map((p) => `${p.county}/${p.subcounty}`)).size).toBe(params.length);
  });

  it("links every town to an advice URL in its own sub-county", async () => {
    const areas = await popularAreas();
    expect(areas.map((a) => a.name)).toEqual(POPULAR_TOWNS.map((t) => t.name));
    for (const a of areas) {
      const url = new URL(a.href, "http://x");
      const [, , county, sub] = url.pathname.split("/");
      const loc = await locate(Number(url.searchParams.get("lat")), Number(url.searchParams.get("lon")));
      expect(loc?.county.slug).toBe(county);
      expect(loc?.subcounty.slug).toBe(sub);
    }
    expect(areas.find((a) => a.name === "Kitale")?.href).toBe("/advice/trans-nzoia/saboti?lat=1.0&lon=35.0");
  });
});

describe("remembered area", () => {
  const good = { county: "Kiambu", countySlug: "kiambu", subcounty: "Gatundu North", subcountySlug: "gatundu-north", lat: -0.9, lon: 36.8 };

  it("reads back what was saved", () => {
    expect(parseLastArea(JSON.stringify(good))).toEqual(good);
  });

  it("ignores missing, broken or tampered values", () => {
    expect(parseLastArea(null)).toBeNull();
    expect(parseLastArea("{not json")).toBeNull();
    expect(parseLastArea(JSON.stringify({ ...good, countySlug: "../../evil" }))).toBeNull();
    expect(parseLastArea(JSON.stringify({ ...good, lat: 51.5 }))).toBeNull();
  });
});
