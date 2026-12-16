// FP-4.3: project the county and sub-county boundaries to SVG paths once, so the map page draws Kenya without any
// map library or client-side projection.
//
// Usage: npm run geo:map   (after npm run geo:build; reads public/geo)
//
// Writes src/lib/map/kenya-map.json (server-only data):
//   counties     47 paths with names, short labels and label points (drawn on every map page)
//   subcounties  290 outline paths, keyed "county/sub-county" (one is drawn: the visitor's area)
// Projection: equirectangular, x scaled by cos(latitude) at the middle of Kenya, 1 unit ≈ 1.6 km.
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const GEO = resolve(import.meta.dirname, "../../public/geo");
const OUT = resolve(import.meta.dirname, "../../src/lib/map/kenya-map.json");
const read = (name) => JSON.parse(readFileSync(resolve(GEO, name), "utf8"));

const WIDTH = 560;
const PAD = 6;
// Counties whose outline box is larger than this (in square units) get a short label on the map (mockup).
const LABEL_MIN_AREA = 3200;

// Short labels for the map (mockup). Keyed by county slug; every county must have one.
const SHORT = {
  mombasa: "MSA", kwale: "KWL", kilifi: "KLF", "tana-river": "TRV", lamu: "LMU", "taita-taveta": "TTV",
  garissa: "GRS", wajir: "WJR", mandera: "MDR", marsabit: "MSB", isiolo: "ISL", meru: "MRU",
  "tharaka-nithi": "TNT", embu: "EMB", kitui: "KTU", machakos: "MCK", makueni: "MKN", nyandarua: "NDR",
  nyeri: "NYR", kirinyaga: "KRN", muranga: "MRG", kiambu: "KMB", turkana: "TKN", "west-pokot": "WPK",
  samburu: "SMB", "trans-nzoia": "TNZ", "uasin-gishu": "UGS", "elgeyo-marakwet": "EMK", nandi: "NDI",
  baringo: "BRN", laikipia: "LKP", nakuru: "NKR", narok: "NRK", kajiado: "KJD", kericho: "KRC", bomet: "BMT",
  kakamega: "KKG", vihiga: "VHG", bungoma: "BGM", busia: "BSA", siaya: "SYA", kisumu: "KSM", "homa-bay": "HMB",
  migori: "MGR", kisii: "KSI", nyamira: "NMR", nairobi: "NBO",
};

const counties = read("ken-counties.geojson");
const subcounties = read("ken-subcounties.geojson");
const areas = read("ken-areas.json");

const rings = (geometry) => (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates).flat();
let lonMin = Infinity, lonMax = -Infinity, latMin = Infinity, latMax = -Infinity;
for (const f of counties.features) {
  for (const ring of rings(f.geometry)) {
    for (const [lon, lat] of ring) {
      lonMin = Math.min(lonMin, lon); lonMax = Math.max(lonMax, lon);
      latMin = Math.min(latMin, lat); latMax = Math.max(latMax, lat);
    }
  }
}
const cosLat = Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
const k = (WIDTH - 2 * PAD) / ((lonMax - lonMin) * cosLat);
const HEIGHT = Math.ceil((latMax - latMin) * k + 2 * PAD);
const projection = { lonMin, latMax, k, cosLat, pad: PAD };
const project = ([lon, lat]) => [Math.round(PAD + (lon - lonMin) * cosLat * k), Math.round(PAD + (latMax - lat) * k)];

/** Relative, integer SVG path; repeated points are dropped. */
function pathOf(geometry) {
  let d = "";
  for (const ring of rings(geometry)) {
    const pts = ring.map(project).filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
    if (pts.length < 3) continue;
    d += `M${pts[0][0]} ${pts[0][1]}`;
    let s = "l";
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0];
      const dy = pts[i][1] - pts[i - 1][1];
      s += `${i > 1 && dx >= 0 ? " " : ""}${dx}${dy >= 0 ? " " : ""}${dy}`;
    }
    d += `${s}z`;
  }
  return d;
}

function boxArea(geometry) {
  const pts = rings(geometry).flat().map(project);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
}

const labelPoint = new Map(areas.counties.map((c) => [c.slug, project([c.lon, c.lat])]));
const out = {
  attribution: "Boundaries: IEBC via OCHA, published on HDX (https://data.humdata.org/dataset/cod-ab-ken), CC BY-IGO 3.0. Simplified.",
  width: WIDTH,
  height: HEIGHT,
  projection,
  counties: counties.features
    .map((f) => {
      const { slug, name } = f.properties;
      if (!SHORT[slug]) throw new Error(`No short label for ${slug}`);
      return {
        slug,
        name,
        short: SHORT[slug],
        d: pathOf(f.geometry),
        label: boxArea(f.geometry) >= LABEL_MIN_AREA ? labelPoint.get(slug) : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name)),
  subcounties: Object.fromEntries(
    subcounties.features.map((f) => [`${f.properties.countySlug}/${f.properties.slug}`, pathOf(f.geometry)]),
  ),
};
if (out.counties.length !== 47) throw new Error(`Expected 47 counties, got ${out.counties.length}`);

writeFileSync(OUT, `${JSON.stringify(out)}\n`);
const countyBytes = out.counties.reduce((n, c) => n + c.d.length, 0);
console.log(
  `kenya-map.json: ${WIDTH}×${HEIGHT}, ${out.counties.filter((c) => c.label).length} labelled counties, ` +
    `county paths ${(countyBytes / 1024).toFixed(1)} KB, file ${(statSync(OUT).size / 1024).toFixed(1)} KB`,
);
