// FP-1.1 "Done when": boundary files under 600 KB total; licence in docs/data-sources.md.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { areaIndexSchema, countyBoundariesSchema, subcountyBoundariesSchema } from "@/lib/schemas/geo";

const GEO = join(process.cwd(), "public/geo");
const FILES = ["ken-counties.geojson", "ken-subcounties.geojson", "ken-areas.json"];
const read = (name: string): unknown => JSON.parse(readFileSync(join(GEO, name), "utf8"));

describe("bundled boundary data (public/geo)", () => {
  const counties = countyBoundariesSchema.parse(read("ken-counties.geojson"));
  const subcounties = subcountyBoundariesSchema.parse(read("ken-subcounties.geojson"));
  const index = areaIndexSchema.parse(read("ken-areas.json"));

  it("stays under 600 KB in total", () => {
    const total = FILES.reduce((sum, f) => sum + statSync(join(GEO, f)).size, 0);
    expect(total).toBeLessThan(600 * 1024);
  });

  it("has Kenya's 47 counties and 290 sub-counties, in the maps and the index", () => {
    expect(counties.features).toHaveLength(47);
    expect(index.counties).toHaveLength(47);
    expect(subcounties.features).toHaveLength(290);
    expect(index.subcounties).toHaveLength(290);
    expect(new Set(index.subcounties.map((s) => s.pcode))).toEqual(
      new Set(subcounties.features.map((f) => f.properties.pcode)),
    );
  });

  it("gives every sub-county a unique /county/sub-county URL path", () => {
    const paths = index.subcounties.map((s) => `${s.countySlug}/${s.slug}`);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain("kiambu/gatundu-north");
  });

  it("carries the spelling fixes from the build script (Central Imenti, not Cental)", () => {
    const fixed = { pcode: "KEN.012.008", name: "Central Imenti", slug: "central-imenti" };
    expect(index.subcounties.find((s) => s.pcode === fixed.pcode)).toMatchObject(fixed);
    expect(subcounties.features.find((f) => f.properties.pcode === fixed.pcode)?.properties).toMatchObject(fixed);
    expect(JSON.stringify([index, subcounties])).not.toMatch(/cental/i);
  });

  it("links every sub-county to a county that exists", () => {
    const pcodes = new Set(index.counties.map((c) => c.pcode));
    for (const s of index.subcounties) expect(pcodes).toContain(s.countyPcode);
  });

  it("carries attribution, and the licence is documented", () => {
    for (const data of [counties, subcounties, index]) expect(data.attribution).toMatch(/CC BY-IGO 3\.0/);
    const doc = readFileSync(join(process.cwd(), "docs/data-sources.md"), "utf8");
    expect(doc).toMatch(/CC BY-IGO 3\.0/);
    expect(doc).toMatch(/data\.humdata\.org\/dataset\/cod-ab-ken/);
  });
});
