// FP-0.5 spike: Open-Meteo forecast, batch forecast, archive (normals + soil) and geocoding (spec 2.5).
import { DEMO_CELL, call, log, saveFixture } from "./_shared.ts";

const FORECAST = process.env.OPEN_METEO_BASE_URL || "https://api.open-meteo.com";
const ARCHIVE = "https://archive-api.open-meteo.com";
const GEOCODING = "https://geocoding-api.open-meteo.com";

const DAILY = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "et0_fao_evapotranspiration",
  "wind_speed_10m_max",
  "wind_gusts_10m_max",
  "sunshine_duration",
];
const HOURLY = [
  "temperature_2m",
  "relative_humidity_2m",
  "precipitation",
  "wind_speed_10m",
  "soil_moisture_0_to_1cm",
  "soil_moisture_1_to_3cm",
  "soil_moisture_3_to_9cm",
  "soil_moisture_9_to_27cm",
];
const CURRENT = ["temperature_2m", "precipitation", "wind_speed_10m", "weather_code"];

type Series = Record<string, (number | null)[] | string[]>;
type OMResponse = {
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone?: string;
  utc_offset_seconds?: number;
  daily?: Series & { time: string[] };
  daily_units?: Record<string, string>;
  hourly?: Series & { time: string[] };
  hourly_units?: Record<string, string>;
  current?: Record<string, number | string>;
  error?: boolean;
  reason?: string;
};

const qs = (p: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();

const nulls = (a: unknown[] | undefined) => (a ? a.filter((v) => v === null).length : -1);

function summarise(name: string, block: Series | undefined, keys: string[]) {
  if (!block) return console.log(`  ${name}: MISSING`);
  const len = block.time?.length ?? 0;
  for (const k of keys) {
    const arr = block[k] as unknown[] | undefined;
    console.log(`  ${name}.${k}: ${arr ? `${arr.length}/${len} values, ${nulls(arr)} null` : "MISSING"}`);
  }
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

async function forecast() {
  console.log("\n=== Forecast (single cell, spec parameters) ===");
  const url = `${FORECAST}/v1/forecast?${qs({
    latitude: DEMO_CELL.lat,
    longitude: DEMO_CELL.lon,
    daily: DAILY.join(","),
    hourly: HOURLY.join(","),
    current: CURRENT.join(","),
    past_days: 7,
    forecast_days: 16,
    timezone: "Africa/Nairobi",
  })}`;
  const r = await call(url);
  log("forecast", r);
  const j = JSON.parse(r.text) as OMResponse;
  if (j.error) return console.log("  ERROR:", j.reason);
  console.log(`  grid point returned: ${j.latitude}, ${j.longitude} (asked ${DEMO_CELL.lat}, ${DEMO_CELL.lon}); elevation ${j.elevation} m; tz ${j.timezone}`);
  console.log(`  daily days: ${j.daily?.time.length} (${j.daily?.time[0]} → ${j.daily?.time.at(-1)}); hourly hours: ${j.hourly?.time.length}`);
  summarise("daily", j.daily, DAILY);
  summarise("hourly", j.hourly, HOURLY);
  console.log("  current:", JSON.stringify(j.current));
  console.log("  daily_units:", JSON.stringify(j.daily_units));
  console.log("  hourly soil units:", j.hourly_units?.soil_moisture_0_to_1cm);
  // Where do hourly soil values stop? (models may not forecast soil 16 days ahead)
  const soil = (j.hourly?.soil_moisture_9_to_27cm ?? []) as (number | null)[];
  const lastSoil = soil.findLastIndex((v) => v !== null);
  console.log(`  last non-null soil_moisture_9_to_27cm: ${j.hourly?.time[lastSoil]}`);
  console.log(`  fixture forecast-gatundu.json: ${saveFixture("open-meteo/forecast-gatundu.json", j)} KB`);
  return j;
}

async function forecastArchiveLayers() {
  console.log("\n=== Forecast API: does it offer the archive's soil layers (0–7, 7–28 cm)? ===");
  const r = await call(
    `${FORECAST}/v1/forecast?${qs({
      latitude: DEMO_CELL.lat,
      longitude: DEMO_CELL.lon,
      hourly: "soil_moisture_0_to_7cm,soil_moisture_7_to_28cm",
      forecast_days: 3,
      timezone: "Africa/Nairobi",
    })}`,
  );
  log("forecast 0-7/7-28", r);
  const j = JSON.parse(r.text) as OMResponse;
  if (j.error) return console.log("  NOT AVAILABLE:", j.reason);
  summarise("hourly", j.hourly, ["soil_moisture_0_to_7cm", "soil_moisture_7_to_28cm"]);
}

async function batch() {
  console.log("\n=== Forecast batch (comma-separated coordinates) ===");
  // Three sample county centroids (approx.): Kiambu, Turkana, Mombasa. All 47 come with the boundary data (FP-1.1).
  const pts = [
    [-1.03, 36.83],
    [3.31, 35.57],
    [-4.04, 39.66],
  ];
  const r = await call(
    `${FORECAST}/v1/forecast?${qs({
      latitude: pts.map((p) => p[0]).join(","),
      longitude: pts.map((p) => p[1]).join(","),
      daily: "precipitation_sum",
      forecast_days: 16,
      timezone: "Africa/Nairobi",
    })}`,
  );
  log("batch x3", r);
  const j = JSON.parse(r.text) as OMResponse[] | OMResponse;
  if (!Array.isArray(j)) return console.log("  NOT AN ARRAY:", JSON.stringify(j).slice(0, 200));
  console.log(`  returns an array of ${j.length} objects, same order as input`);
  j.forEach((o, i) => console.log(`   [${i}] ${o.latitude},${o.longitude} days=${o.daily?.time.length} 16-day total=${(o.daily!.precipitation_sum as number[]).reduce((a, b) => a + (b ?? 0), 0).toFixed(1)} mm`));
  console.log(`  fixture forecast-batch.json: ${saveFixture("open-meteo/forecast-batch.json", j)} KB`);

  // URL length for 47 points at 2 decimals: ~47 * 13 chars per axis.
  const fake47 = Array.from({ length: 47 }, () => "-0.00,36.00").join(",");
  console.log(`  est. query length for 47 points: ~${fake47.length + 120} chars (fine for GET)`);
}

async function archive() {
  console.log("\n=== Archive 1991–2020: daily rain (normals) ===");
  const rain = await call(
    `${ARCHIVE}/v1/archive?${qs({
      latitude: DEMO_CELL.lat,
      longitude: DEMO_CELL.lon,
      start_date: "1991-01-01",
      end_date: "2020-12-31",
      daily: "precipitation_sum",
      timezone: "Africa/Nairobi",
    })}`,
    {},
    120_000,
  );
  log("archive rain 30y", rain, rain.ms > 8000 ? "OVER the 8 s adapter timeout" : "within 8 s");
  const rj = JSON.parse(rain.text) as OMResponse;
  if (rj.error) console.log("  ERROR:", rj.reason);
  else {
    console.log(`  grid point: ${rj.latitude}, ${rj.longitude}; days ${rj.daily?.time.length}; nulls ${nulls(rj.daily?.precipitation_sum as unknown[])}`);
    // Compact JSON: ~11k values.
    console.log(`  fixture archive-rain-1991-2020.json: ${saveFixture("open-meteo/archive-rain-1991-2020.json", JSON.stringify(rj))} KB`);
  }

  console.log("\n=== Archive soil moisture: spec asks for HOURLY 0–7 / 7–28 cm over 30 years ===");
  const daily = await call(
    `${ARCHIVE}/v1/archive?${qs({
      latitude: DEMO_CELL.lat,
      longitude: DEMO_CELL.lon,
      start_date: "1991-01-01",
      end_date: "2020-12-31",
      daily: "soil_moisture_0_to_7cm_mean,soil_moisture_7_to_28cm_mean",
      timezone: "Africa/Nairobi",
    })}`,
    {},
    120_000,
  );
  log("archive soil DAILY means 30y", daily);
  const dj = JSON.parse(daily.text) as OMResponse;
  if (dj.error) console.log("  daily soil means NOT AVAILABLE:", dj.reason);
  else {
    summarise("daily", dj.daily, ["soil_moisture_0_to_7cm_mean", "soil_moisture_7_to_28cm_mean"]);
    console.log(`  fixture archive-soil-daily-1991-2020.json: ${saveFixture("open-meteo/archive-soil-daily-1991-2020.json", JSON.stringify(dj))} KB`);
  }

  // Hourly for one year only, to measure the cost of the spec's literal request.
  const hourly = await call(
    `${ARCHIVE}/v1/archive?${qs({
      latitude: DEMO_CELL.lat,
      longitude: DEMO_CELL.lon,
      start_date: "2020-01-01",
      end_date: "2020-12-31",
      hourly: "soil_moisture_0_to_7cm,soil_moisture_7_to_28cm",
      timezone: "Africa/Nairobi",
    })}`,
    {},
    120_000,
  );
  log("archive soil HOURLY 1 year", hourly, `→ 30 years ≈ ${((hourly.bytes * 30) / 1024 / 1024).toFixed(0)} MB`);
}

async function fairComparison() {
  console.log("\n=== Fair comparison: forecast-API soil vs archive (ERA5) soil, same past days ===");
  // The forecast API returns up to 92 past days, so we can line both sources up over ~a month.
  const fr = await call(
    `${FORECAST}/v1/forecast?${qs({
      latitude: DEMO_CELL.lat,
      longitude: DEMO_CELL.lon,
      hourly: [
        "soil_moisture_0_to_1cm", "soil_moisture_1_to_3cm", "soil_moisture_3_to_9cm", "soil_moisture_9_to_27cm",
        "soil_moisture_0_to_7cm", "soil_moisture_7_to_28cm",
      ].join(","),
      past_days: 40,
      forecast_days: 1,
      timezone: "Africa/Nairobi",
    })}`,
    {},
    30_000,
  );
  log("forecast soil, 40 past days", fr);
  const f = JSON.parse(fr.text) as OMResponse;
  const end = new Date(Date.now() - 2 * 86400_000);
  const start = new Date(Date.now() - 40 * 86400_000);
  const ar = await call(
    `${ARCHIVE}/v1/archive?${qs({
      latitude: DEMO_CELL.lat,
      longitude: DEMO_CELL.lon,
      start_date: ymd(start),
      end_date: ymd(end),
      hourly: "soil_moisture_0_to_7cm,soil_moisture_7_to_28cm",
      timezone: "Africa/Nairobi",
    })}`,
    {},
    30_000,
  );
  log("archive soil, same window", ar);
  const a = JSON.parse(ar.text) as OMResponse;
  if (f.error || a.error || !f.hourly || !a.hourly) return console.log("  ERROR:", f.reason ?? a.reason);

  const n = (v: unknown) => (typeof v === "number" ? v : NaN);
  const fH = f.hourly;
  const aH = a.hourly;
  const fIdx = new Map(fH.time.map((t, i) => [t, i]));
  type Acc = { thin: number[]; same: number[]; arch: number[] };
  const byDay = new Map<string, Acc>();
  aH.time.forEach((t, i) => {
    const j = fIdx.get(t);
    if (j === undefined) return;
    const thin = (n(fH.soil_moisture_0_to_1cm[j]) * 1 + n(fH.soil_moisture_1_to_3cm[j]) * 2 + n(fH.soil_moisture_3_to_9cm[j]) * 6 + n(fH.soil_moisture_9_to_27cm[j]) * 18) / 27;
    const same = (n(fH.soil_moisture_0_to_7cm[j]) * 7 + n(fH.soil_moisture_7_to_28cm[j]) * 21) / 28;
    const arch = (n(aH.soil_moisture_0_to_7cm[i]) * 7 + n(aH.soil_moisture_7_to_28cm[i]) * 21) / 28;
    if ([thin, same, arch].some(Number.isNaN)) return;
    const d = t.slice(0, 10);
    const e = byDay.get(d) ?? { thin: [], same: [], arch: [] };
    e.thin.push(thin); e.same.push(same); e.arch.push(arch);
    byDay.set(d, e);
  });
  const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const days = [...byDay].map(([day, e]) => ({ day, thin0to27: mean(e.thin), same0to28: mean(e.same), archive0to28: mean(e.arch) }));
  if (!days.length) return console.log("  no overlapping days");

  // Terciles of the archive's own 30-year daily means, to see if the bias would change the Dry/Moist/Wet class.
  const stats = (k: "thin0to27" | "same0to28") => {
    const diffs = days.map((d) => d[k] - d.archive0to28);
    return { meanDiff: mean(diffs), maxAbsDiff: Math.max(...diffs.map(Math.abs)) };
  };
  console.log(`  ${days.length} overlapping days (${days[0].day} → ${days.at(-1)!.day})`);
  console.log(`  archive 0–28 cm range in window: ${Math.min(...days.map((d) => d.archive0to28)).toFixed(3)}–${Math.max(...days.map((d) => d.archive0to28)).toFixed(3)} m³/m³`);
  const thin = stats("thin0to27");
  const same = stats("same0to28");
  console.log(`  forecast 0–27 cm (spec's layers) − archive: mean ${thin.meanDiff.toFixed(3)}, max |diff| ${thin.maxAbsDiff.toFixed(3)} m³/m³`);
  console.log(`  forecast 0–7/7–28 cm (archive's layers) − archive: mean ${same.meanDiff.toFixed(3)}, max |diff| ${same.maxAbsDiff.toFixed(3)} m³/m³`);
  saveFixture("open-meteo/soil-comparison.json", { cell: DEMO_CELL, unit: "m³/m³", days, thin0to27VsArchive: thin, same0to28VsArchive: same });
}

async function geocoding() {
  console.log("\n=== Geocoding ===");
  for (const name of ["Gatundu", "Gatu", "Kitale"]) {
    const r = await call(`${GEOCODING}/v1/search?${qs({ name, count: 8, language: "en", countryCode: "KE", format: "json" })}`);
    const j = JSON.parse(r.text) as { results?: { name: string; admin1?: string; admin2?: string; feature_code?: string; latitude: number; longitude: number; country_code?: string }[] };
    log(`geocoding "${name}"`, r, `${j.results?.length ?? 0} results`);
    for (const x of j.results ?? []) console.log(`   ${x.name} · ${x.admin1 ?? "-"} / ${x.admin2 ?? "-"} · ${x.feature_code} · ${x.country_code} · ${x.latitude},${x.longitude}`);
    saveFixture(`open-meteo/geocoding-${name.toLowerCase()}.json`, j);
  }
  const sw = await call(`${GEOCODING}/v1/search?${qs({ name: "Gatundu", count: 8, language: "sw", countryCode: "KE" })}`);
  log('geocoding "Gatundu" language=sw (spec lists en|sw; app is English-only)', sw);
}

async function step<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    console.log(`  ${name} FAILED: ${(e as Error).name}: ${(e as Error).message}`);
    return undefined;
  }
}

const only = process.argv[2]; // optional: run one section, e.g. "archive"
if (!only || only === "forecast") await step("forecast", forecast);
if (!only || only === "layers") await step("layers", forecastArchiveLayers);
if (!only || only === "batch") await step("batch", batch);
if (!only || only === "archive") await step("archive", archive);
if (!only || only === "compare") await step("compare", fairComparison);
if (!only || only === "geocoding") await step("geocoding", geocoding);
