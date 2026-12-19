// FP-6.3: Lighthouse budget for every page type, on a production build (`npm run build && npm run start`).
//   npm run lighthouse -- [baseUrl] [runs]   defaults: http://localhost:3000, 3 runs per page
// Uses `npx lighthouse@12` (no install, no account; 13 needs Node 22.19+) with mobile settings: slow 4G, simulated.
// The CPU slowdown targets a mid-tier phone and is calibrated to this machine, as Lighthouse's docs/throttling.md
// advises (its default 4x assumes a high-end desktop): a first run measures the benchmark index (BI), then
// BI >= 1500 → 4x, 800–1500 → 2x, below 800 (already a phone-class CPU) → 1x. LH_CPU_SLOWDOWN overrides it.
// LH_METHOD=devtools applies the throttling for real and measures, instead of simulating it (Lighthouse's default).
// Results vary from run to run, so each page runs several times and the run with the median LCP stands for it.
// Set CHROME_PATH if Chrome is not found (e.g. Playwright's Chromium). Each page is opened once first, so the
// server's caches are warm, as they are for visitors to popular areas. Exits 1 when any page misses the budget in
// scripts/perf/budget.json.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const RUNS = Number(process.argv[3] ?? 3);
const METHOD = process.env.LH_METHOD === "devtools" ? "devtools" : "simulate";
const budget = JSON.parse(readFileSync(new URL("./budget.json", import.meta.url), "utf8"));
const AREA = "kiambu/gatundu-north?lat=-0.9&lon=36.8";
const pages = ["/", ...["advice", "forecast", "season", "map", "crops", "market", "ask"].map((tab) => `/${tab}/${AREA}`)];

// On Windows npx is a .cmd file, which needs a shell: quote every argument (the URLs contain &).
const WIN = process.platform === "win32";
const arg = (a) => (WIN ? `"${a}"` : a);
const dir = mkdtempSync(join(tmpdir(), "fp-lh-"));

let cpuSlowdown = 4;

function lighthouse(url) {
  const out = join(dir, "report.json");
  execFileSync(
    "npx",
    [
      "--yes",
      "lighthouse@12",
      url,
      "--only-categories=performance,accessibility",
      "--output=json",
      `--output-path=${out}`,
      "--chrome-flags=--headless=new --no-first-run",
      "--quiet",
      `--throttling.cpuSlowdownMultiplier=${cpuSlowdown}`,
      `--throttling-method=${METHOD}`,
    ].map(arg),
    { stdio: ["ignore", "ignore", "inherit"], shell: WIN },
  );
  return JSON.parse(readFileSync(out, "utf8"));
}

const rows = [];
let failed = false;
try {
  if (process.env.LH_CPU_SLOWDOWN) cpuSlowdown = Number(process.env.LH_CPU_SLOWDOWN);
  else {
    const bi = lighthouse(base + "/").environment.benchmarkIndex;
    cpuSlowdown = bi >= 1500 ? 4 : bi >= 800 ? 2 : 1;
    console.log(`Benchmark index ${Math.round(bi)}: CPU slowdown ${cpuSlowdown}x (mid-tier phone)`);
  }
  for (const path of pages) {
    const url = base + path;
    await fetch(url)
      .then((r) => r.text())
      .catch(() => {}); // warm the server caches
    const runs = Array.from({ length: RUNS }, () => lighthouse(url));
    const lcp = (r) => r.audits["largest-contentful-paint"].numericValue;
    const lhr = runs.sort((x, y) => lcp(x) - lcp(y))[Math.floor(runs.length / 2)];
    const a = lhr.audits;
    const row = {
      page: path.split("?")[0],
      perf: Math.round(lhr.categories.performance.score * 100),
      a11y: Math.round(lhr.categories.accessibility.score * 100),
      lcpMs: Math.round(lcp(lhr)),
      cls: Number(a["cumulative-layout-shift"].numericValue.toFixed(3)),
      tbtMs: Math.round(a["total-blocking-time"].numericValue),
      cpu: Math.round(lhr.environment.benchmarkIndex),
    };
    const misses = [
      row.lcpMs > budget.lcpMs && `LCP ${row.lcpMs} ms > ${budget.lcpMs}`,
      row.cls > budget.cls && `CLS ${row.cls} > ${budget.cls}`,
      row.tbtMs > budget.tbtMs && `TBT ${row.tbtMs} ms > ${budget.tbtMs}`,
      lhr.categories.accessibility.score < budget.accessibility && `a11y ${row.a11y} < ${budget.accessibility * 100}`,
    ].filter(Boolean);
    row.result = misses.length ? `FAIL: ${misses.join("; ")}` : "ok";
    failed ||= misses.length > 0;
    rows.push(row);
    console.log(`${misses.length ? "FAIL" : "ok  "} ${row.page}  LCP ${row.lcpMs} ms, CLS ${row.cls}, TBT ${row.tbtMs} ms`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
// cpu: Lighthouse's benchmark of this machine during the run (higher is faster).
console.log(`Throttling ${METHOD}, CPU slowdown ${cpuSlowdown}x, median of ${RUNS} runs per page`);
console.table(rows);
process.exit(failed ? 1 : 0);
