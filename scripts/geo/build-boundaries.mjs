// FP-1.1: build public/geo from the HDX COD-AB Kenya boundaries (see docs/data-sources.md).
//
// Usage: npm run geo:build -- <dir>
//   <dir> holds ken_admin1.geojson and ken_admin2.geojson, unzipped from
//   ken_admin_boundaries.geojson.zip on https://data.humdata.org/dataset/cod-ab-ken
//
// Writes:
//   public/geo/ken-counties.geojson      47 counties, simplified (map + point-in-polygon)
//   public/geo/ken-subcounties.geojson   290 sub-counties, simplified (point-in-polygon)
//   public/geo/ken-areas.json            names, slugs and label points (search index, fallback)
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import mapshaper from "mapshaper";

const [inputDir] = process.argv.slice(2);
if (!inputDir) {
  console.error("Usage: npm run geo:build -- <dir with ken_admin1.geojson and ken_admin2.geojson>");
  process.exit(1);
}

const OUT = resolve(import.meta.dirname, "../../public/geo");
const SOURCE = {
  dataset: "Kenya - Subnational Administrative Boundaries (COD-AB)",
  url: "https://data.humdata.org/dataset/cod-ab-ken",
  provider: "IEBC via OCHA, published on HDX",
  licence: "CC BY-IGO 3.0",
};
const ATTRIBUTION = `Boundaries: ${SOURCE.provider} (${SOURCE.url}), ${SOURCE.licence}. Simplified.`;

// The Ilemi Triangle (pcode XIT) is a disputed area, not one of Kenya's 47 counties (docs/data-sources.md).
const EXCLUDE = "adm1_pcode !== 'XIT'";
// Share of removable vertices kept by Visvalingam simplification. Tuned to fit the 600 KB budget.
const KEEP = { counties: "6%", subcounties: "5%" };
// 0.001° ≈ 110 m: far finer than the 0.1° (≈ 11 km) grid the app rounds visitors to.
const PRECISION = "0.001";
const round3 = (n) => Math.round(n * 1000) / 1000;
// Spelling mistakes in the source names, keyed by pcode (docs/data-sources.md). Fixed before slugs are made.
const NAME_FIXES = { "KEN.012.008": { from: "Cental Imenti", to: "Central Imenti" } };
const subcountyName = (pcode, name) => {
  const fix = NAME_FIXES[pcode];
  if (!fix) return name;
  if (name !== fix.from) throw new Error(`NAME_FIXES ${pcode}: expected "${fix.from}", got "${name}"`);
  return fix.to;
};

function slugify(name) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function run(commands, input) {
  const out = await mapshaper.applyCommands(commands, input);
  return JSON.parse(out["out.json"].toString());
}

const raw = {
  "admin1.json": readFileSync(join(inputDir, "ken_admin1.geojson"), "utf8"),
  "admin2.json": readFileSync(join(inputDir, "ken_admin2.geojson"), "utf8"),
};

const simplify = (file, keep, fields) =>
  run(
    `-i ${file} -filter "${EXCLUDE}" -simplify visvalingam weighted ${keep} keep-shapes ` +
      `-clean -filter-fields ${fields} -o out.json format=geojson precision=${PRECISION}`,
    raw,
  );

const counties = await simplify("admin1.json", KEEP.counties, "adm1_pcode,adm1_name");
const subcounties = await simplify("admin2.json", KEEP.subcounties, "adm2_pcode,adm2_name,adm1_pcode,adm1_name");

// Label points come from the full-detail polygons: mapshaper's "inner" point always lies inside the shape,
// unlike a geometric centroid (which can land in the sea or a lake for coastal and lakeside areas).
const points = async (file, fields) =>
  (
    await run(
      `-i ${file} -filter "${EXCLUDE}" -points inner -filter-fields ${fields} -o out.json format=geojson`,
      raw,
    )
  ).features.map((f) => ({ ...f.properties, lon: round3(f.geometry.coordinates[0]), lat: round3(f.geometry.coordinates[1]) }));

const countyPoints = await points("admin1.json", "adm1_pcode,adm1_name");
const subcountyPoints = await points("admin2.json", "adm2_pcode,adm2_name,adm1_pcode,adm1_name");

const countyProps = (p) => ({ pcode: p.adm1_pcode, name: p.adm1_name, slug: slugify(p.adm1_name) });
const subcountyProps = (p) => ({
  pcode: p.adm2_pcode,
  name: subcountyName(p.adm2_pcode, p.adm2_name),
  slug: slugify(subcountyName(p.adm2_pcode, p.adm2_name)),
  countyPcode: p.adm1_pcode,
  county: p.adm1_name,
  countySlug: slugify(p.adm1_name),
});

const byPcode = (a, b) => a.pcode.localeCompare(b.pcode);
const featureCollection = (fc, props) => ({
  type: "FeatureCollection",
  attribution: ATTRIBUTION,
  features: fc.features
    .map((f) => ({ type: "Feature", properties: props(f.properties), geometry: f.geometry }))
    .sort((a, b) => byPcode(a.properties, b.properties)),
});

// The Ilemi Triangle is not drawn or named as an area, but locate (FP-1.2) still treats a point there as in
// Kenya and gives it the nearest sub-county. A coarse outline is enough for that.
const ilemi = await run(
  `-i admin1.json -filter "adm1_pcode === 'XIT'" -simplify visvalingam weighted 5% keep-shapes ` +
    `-o out.json format=geojson precision=0.01`,
  raw,
);

const areas = {
  attribution: ATTRIBUTION,
  source: SOURCE,
  counties: countyPoints.map((p) => ({ ...countyProps(p), lat: p.lat, lon: p.lon })).sort(byPcode),
  subcounties: subcountyPoints.map((p) => ({ ...subcountyProps(p), lat: p.lat, lon: p.lon })).sort(byPcode),
  fallbackRegions: ilemi.features.map((f) => ({ name: f.properties.adm1_name, geometry: f.geometry })),
};

// Guard the invariants the app relies on.
if (areas.counties.length !== 47) throw new Error(`Expected 47 counties, got ${areas.counties.length}`);
const paths = areas.subcounties.map((s) => `${s.countySlug}/${s.slug}`);
const dupes = paths.filter((p, i) => paths.indexOf(p) !== i);
if (dupes.length) throw new Error(`Duplicate sub-county URL paths: ${dupes.join(", ")}`);

const files = {
  "ken-counties.geojson": featureCollection(counties, countyProps),
  "ken-subcounties.geojson": featureCollection(subcounties, subcountyProps),
  "ken-areas.json": areas,
};
let total = 0;
for (const [name, data] of Object.entries(files)) {
  const path = join(OUT, name);
  writeFileSync(path, JSON.stringify(data) + "\n");
  const size = statSync(path).size;
  total += size;
  console.log(`${name.padEnd(26)} ${(size / 1024).toFixed(1).padStart(7)} KB`);
}
console.log(`${"total".padEnd(26)} ${(total / 1024).toFixed(1).padStart(7)} KB (budget 600 KB)`);
console.log(`${areas.counties.length} counties, ${areas.subcounties.length} sub-counties`);
