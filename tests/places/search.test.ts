// FP-1.3: "Gatu" lists Gatundu North first; geocoding supplements the bundled sub-counties.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadBoundaries } from "@/lib/advice/boundaries";
import { locate, subcountyCell } from "@/lib/advice/locate";
import { clearGeocodeCache, geocode } from "@/lib/integrations/open-meteo-geocoding";
import { UpstreamError } from "@/lib/integrations/http";
import { adviceHref } from "@/lib/places/href";
import { createSubcountySearch, mergePlaces, searchPlaces } from "@/lib/places/search";
import { placesQuerySchema, type Place } from "@/lib/schemas/places";

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo", name), "utf8");
const jsonResponse = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "application/json" } });

describe("sub-county search (bundled index)", async () => {
  const search = createSubcountySearch((await loadBoundaries()).index.subcounties);
  const names = (q: string, limit?: number) => search(q, limit).map((s) => s.name);

  it('lists Gatundu North first for "Gatu", then Gatundu South', () => {
    expect(names("Gatu").slice(0, 2)).toEqual(["Gatundu North", "Gatundu South"]);
    expect(names("gatu")[0]).toBe("Gatundu North");
    expect(names("  GATU ")[0]).toBe("Gatundu North");
  });

  it("matches the start of any word, then the county", () => {
    expect(names("north", 20)).toContain("Gatundu North");
    expect(names("north")[0]).toBe("North Horr"); // name starts with the query: ranked above a later word
    expect(search("kiambu").every((s) => s.county === "Kiambu" || s.name === "Kiambu")).toBe(true);
    expect(names("kiambu")[0]).toBe("Kiambu");
  });

  it("forgives typos and apostrophes", () => {
    expect(names("Gatndu")).toContain("Gatundu North");
    expect(names("muranga")[0]).toBe("Gatanga"); // county match, alphabetical: all seven are in Murang'a
    expect(search("muranga", 10).map((x) => x.county)).toEqual(Array(7).fill("Murang'a"));
  });

  it("returns at most five sub-counties and nothing for one letter", () => {
    expect(search("na").length).toBeLessThanOrEqual(5);
    expect(search("g")).toEqual([]);
  });
});

describe("Open-Meteo geocoding adapter", () => {
  beforeEach(() => clearGeocodeCache());

  it("asks for Kenya in English and maps the fixture", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(fixture("geocoding-kitale.json")));
    const places = await geocode("Kitale", { fetchImpl });
    const url = new URL(String((fetchImpl.mock.calls[0] as unknown[])[0]));
    expect(url.host).toBe("geocoding-api.open-meteo.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ name: "kitale", countryCode: "KE", language: "en" });
    expect(places[0]).toMatchObject({ name: "Kitale", lat: 1.01572, lon: 35.00622 });
  });

  it("caches a query for 30 days", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(fixture("geocoding-gatu.json")));
    await geocode("gatu", { fetchImpl, now: 0 });
    await geocode("Gatu ", { fetchImpl, now: 29 * 86_400_000 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await geocode("gatu", { fetchImpl, now: 31 * 86_400_000 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("returns an empty list when nothing matches", async () => {
    const places = await geocode("zzzz", { fetchImpl: async () => jsonResponse('{"generationtime_ms":0.1}') });
    expect(places).toEqual([]);
  });

  it("retries once on a 5xx, then gives up", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse("{}", 503));
    await expect(geocode("nakuru", { fetchImpl, backoffMs: 0 })).rejects.toBeInstanceOf(UpstreamError);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 400", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse('{"error":true}', 400));
    await expect(geocode("nakuru", { fetchImpl, backoffMs: 0 })).rejects.toBeInstanceOf(UpstreamError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("searchPlaces (merged)", () => {
  beforeEach(() => {
    clearGeocodeCache();
    vi.restoreAllMocks();
  });

  it("puts sub-counties first and adds geocoded towns with their sub-county", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(fixture("geocoding-gatu.json")));
    const { results, complete } = await searchPlaces("gatu");
    expect(complete).toBe(true);
    expect(results[0]).toMatchObject({ kind: "subcounty", name: "Gatundu North", county: "Kiambu", lat: -0.9, lon: 36.8 });
    expect(results[1]).toMatchObject({ kind: "subcounty", name: "Gatundu South" });
    const towns = results.filter((r) => r.kind === "place");
    expect(towns.length).toBeGreaterThan(0);
    for (const t of towns) expect(t.subcountySlug).toMatch(/^[a-z0-9-]+$/);
    expect(results.length).toBeLessThanOrEqual(8);
    // The first search loads and indexes the bundled boundaries, which can take over 5 s in a busy parallel run.
  }, 30_000);

  it("still answers with sub-counties when geocoding is down", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { results, complete } = await searchPlaces("gatundu");
    expect(complete).toBe(false);
    expect(results.map((r) => r.name)).toEqual(["Gatundu North", "Gatundu South"]);
  });

  it("does not call geocoding for two letters", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    await searchPlaces("ga");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("mergePlaces", () => {
  const p = (over: Partial<Place>): Place => ({
    id: "x",
    kind: "place",
    name: "X",
    subcounty: "S",
    subcountySlug: "s",
    county: "C",
    countySlug: "c",
    lat: 0,
    lon: 0,
    ...over,
  });

  it("drops towns named like a listed sub-county and duplicate town cells", () => {
    const merged = mergePlaces(
      [p({ id: "sc:1", kind: "subcounty", name: "Kiambu" })],
      [p({ id: "gn:1", name: "Kiambu" }), p({ id: "gn:2", name: "Ruiru" }), p({ id: "gn:3", name: "Ruiru" })],
    );
    expect(merged.map((m) => m.id)).toEqual(["sc:1", "gn:2"]);
  });
});

describe("sub-county cells and links", () => {
  it("gives every sub-county a cell, and most of them a cell inside it", async () => {
    const { index } = await loadBoundaries();
    let inside = 0;
    for (const s of index.subcounties) {
      const cell = await subcountyCell(s.pcode);
      expect(cell).toBeDefined();
      if ((await locate(cell!.lat, cell!.lon))?.subcounty.pcode === s.pcode) inside++;
    }
    // Some Nairobi and Mombasa sub-counties are smaller than a 0.1° cell.
    expect(inside / index.subcounties.length).toBeGreaterThan(0.9);
  });

  it("builds the advice URL with grid coordinates", () => {
    expect(adviceHref({ countySlug: "kiambu", subcountySlug: "gatundu-north", lat: -0.908, lon: 36.842 })).toBe(
      "/advice/kiambu/gatundu-north?lat=-0.9&lon=36.8",
    );
  });

  it("validates the query", () => {
    expect(placesQuerySchema.parse({ q: "  Gatu " }).q).toBe("gatu");
    expect(placesQuerySchema.safeParse({ q: "g" }).success).toBe(false);
    expect(placesQuerySchema.safeParse({ q: "<script>" }).success).toBe(false);
    expect(placesQuerySchema.parse({ q: "Murang'a" }).q).toBe("murang'a");
  });
});
