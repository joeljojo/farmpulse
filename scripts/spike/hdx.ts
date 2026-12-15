// FP-0.5 spike: HDX HAPI food prices (spec 2.5 — path marked "Verify in Phase 0").
import { call, env, log, saveFixture } from "./_shared.ts";

const BASE = "https://hapi.humdata.org";
const SPEC_PATH = "/api/v2/food-security-nutrition-poverty/food-prices-market-monitor";
// base64 padding is easy to lose when copying; HAPI rejects the identifier without it.
const rawId = env("HDX_APP_ID");
const appId = rawId.padEnd(Math.ceil(rawId.length / 4) * 4, "=");

const qs = (p: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();

type Row = Record<string, unknown>;

// 1. Discover the real paths from the published OpenAPI document.
console.log("=== HDX HAPI: discover food-price endpoints ===");
const spec = await call(`${BASE}/openapi.json`, {}, 30_000);
log("openapi.json", spec);
let paths: string[] = [];
try {
  const doc = JSON.parse(spec.text) as { info?: { version?: string }; paths?: Record<string, Record<string, { parameters?: { name: string; in: string; required?: boolean }[] }>> };
  console.log(`  API version: ${doc.info?.version}`);
  paths = Object.keys(doc.paths ?? {}).filter((p) => /price|market/i.test(p));
  for (const p of paths) {
    const params = (doc.paths![p].get?.parameters ?? []).map((x) => `${x.name}${x.required ? "*" : ""}`);
    console.log(`  ${p}\n     params: ${params.join(", ")}`);
  }
  console.log(`  spec path present: ${paths.includes(SPEC_PATH)}`);
} catch {
  console.log("  could not parse openapi.json:", spec.text.slice(0, 200));
}

// 2. Call the spec's path (or the discovered food-price path) for Kenya.
const path = paths.includes(SPEC_PATH) ? SPEC_PATH : (paths.find((p) => /food-price/i.test(p)) ?? SPEC_PATH);
console.log(`\n=== Kenya food prices via ${path} ===`);
const r = await call(
  `${BASE}${path}?${qs({ location_code: "KEN", output_format: "json", limit: 1000, offset: 0, app_identifier: appId })}`,
  {},
  30_000,
);
log("food prices KEN (limit 1000)", r);
if (r.status !== 200) {
  console.log("  body:", r.text.slice(0, 400));
  process.exit(0);
}
const body = JSON.parse(r.text) as { data?: Row[] } | Row[];
const rows: Row[] = Array.isArray(body) ? body : (body.data ?? []);
console.log(`  envelope: ${Array.isArray(body) ? "bare array" : `object with keys ${Object.keys(body).join(", ")}`}; rows: ${rows.length}`);
if (!rows.length) process.exit(0);

console.log(`  fields: ${Object.keys(rows[0]).join(", ")}`);
const uniq = (k: string) => [...new Set(rows.map((x) => x[k]).filter((v) => v !== undefined && v !== null))];
for (const k of ["market_name", "admin1_name", "admin2_name", "commodity_name", "commodity_category", "unit", "currency_code", "price_flag", "price_type"]) {
  if (k in rows[0]) {
    const u = uniq(k);
    console.log(`  ${k}: ${u.length} distinct — ${u.slice(0, 12).join(" | ")}${u.length > 12 ? " | …" : ""}`);
  }
}
const dates = uniq("reference_period_start").map(String).sort();
console.log(`  reference_period_start: ${dates[0]} → ${dates.at(-1)} (${dates.length} distinct)`);
const latLon = rows.filter((x) => typeof x.lat === "number" && typeof x.lon === "number").length;
console.log(`  rows with lat/lon: ${latLon}/${rows.length}`);

// Is limit 1000 the whole set? Ask for the next page.
const next = await call(
  `${BASE}${path}?${qs({ location_code: "KEN", output_format: "json", limit: 1000, offset: 1000, app_identifier: appId })}`,
  {},
  30_000,
);
const nextRows = (() => {
  try {
    const b = JSON.parse(next.text) as { data?: Row[] } | Row[];
    return Array.isArray(b) ? b : (b.data ?? []);
  } catch {
    return [];
  }
})();
log("page 2 (offset 1000)", next, `${nextRows.length} rows → ${nextRows.length ? "pagination needed" : "1000 covers all"}`);

// Nairobi markets, for the "Gatundu → Nairobi market" acceptance check (FP-5.1).
const nairobi = rows.filter((x) => /nairobi/i.test(String(x.admin1_name ?? "")) || /nairobi/i.test(String(x.market_name ?? "")));
console.log(`  Nairobi rows on page 1: ${nairobi.length}; markets: ${[...new Set(nairobi.map((x) => x.market_name))].join(", ")}`);

// Fixture: a small, representative sample (page 1 can be large).
const sample = rows.slice(0, 60);
console.log(`  fixture hdx/food-prices-ken.json: ${saveFixture("hdx/food-prices-ken.json", { note: "First 60 rows of HAPI food prices for KEN (FP-0.5 spike)", path, totalOnPage1: rows.length, data: sample })} KB`);

// 3. Market list (for "nearest market by distance") and Nairobi prices via filters instead of paging everything.
console.log("\n=== Markets in Kenya (metadata/wfp-market) ===");
const mk = await call(`${BASE}/api/v2/metadata/wfp-market?${qs({ location_code: "KEN", output_format: "json", limit: 1000, offset: 0, app_identifier: appId })}`, {}, 30_000);
const markets = (JSON.parse(mk.text) as { data?: Row[] }).data ?? [];
log("wfp-market KEN", mk, `${markets.length} markets`);
const withCoords = markets.filter((m) => typeof m.lat === "number" && typeof m.lon === "number");
console.log(`  with lat/lon: ${withCoords.length}; fields: ${markets[0] ? Object.keys(markets[0]).join(", ") : "-"}`);
const nbo = markets.filter((m) => /nairobi/i.test(String(m.admin1_name ?? m.name ?? "")));
console.log(`  Nairobi markets: ${nbo.map((m) => `${m.name} (${m.lat},${m.lon})`).join("; ") || "none"}`);
// Nearest market to Gatundu (-1.0, 36.9) by straight-line distance.
const km = (a: number, b: number, c: number, d: number) => {
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const nearest = withCoords
  .map((m) => ({ name: String(m.name), admin1: String(m.admin1_name), d: km(-1.0, 36.9, m.lat as number, m.lon as number) }))
  .sort((a, b) => a.d - b.d)
  .slice(0, 4);
console.log(`  nearest to Gatundu: ${nearest.map((n) => `${n.name} / ${n.admin1} ${n.d.toFixed(0)} km`).join("; ")}`);
saveFixture("hdx/markets-ken.json", { data: markets });

console.log("\n=== Nairobi prices (admin1_name=Nairobi) ===");
const np = await call(`${BASE}${path}?${qs({ location_code: "KEN", admin1_name: "Nairobi", output_format: "json", limit: 1000, offset: 0, app_identifier: appId })}`, {}, 30_000);
const nRows = (JSON.parse(np.text) as { data?: Row[] }).data ?? [];
log("prices Nairobi", np, `${nRows.length} rows`);
if (nRows.length) {
  const nd = [...new Set(nRows.map((x) => String(x.reference_period_start)))].sort();
  console.log(`  months: ${nd[0]} → ${nd.at(-1)} (${nd.length})`);
  console.log(`  markets: ${[...new Set(nRows.map((x) => x.market_name))].join(", ")}`);
  console.log(`  commodities: ${[...new Set(nRows.map((x) => x.commodity_name))].join(" | ")}`);
  saveFixture("hdx/food-prices-nairobi.json", { data: nRows.slice(0, 120), totalRows: nRows.length });
}

// Latest month available anywhere in Kenya.
const recent = await call(`${BASE}${path}?${qs({ location_code: "KEN", start_date: "2026-06-01", output_format: "json", limit: 1000, offset: 0, app_identifier: appId })}`, {}, 30_000);
const rRows = (JSON.parse(recent.text) as { data?: Row[] }).data ?? [];
const rd = [...new Set(rRows.map((x) => String(x.reference_period_start)))].sort();
log("prices since 2026-06", recent, `${rRows.length} rows; latest month ${rd.at(-1) ?? "none"}`);
