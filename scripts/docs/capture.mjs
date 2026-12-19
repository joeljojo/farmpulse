// FP-6.4: screenshots for the README (docs/screenshots) and a silent walkthrough video (docs/demo), from a running
// production build:  npm run build && npm run start -- -p 3200  then  node scripts/docs/capture.mjs http://localhost:3200
// Start the server with GEMINI_MOCK=1 so Ask replays the recorded answer instead of calling Gemini.
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const base = (process.argv[2] ?? "http://localhost:3200").replace(/\/$/, "");
const AREA = "kiambu/gatundu-north?lat=-0.9&lon=36.8";
const SHOTS = "docs/screenshots";
const DEMO = "docs/demo";
mkdirSync(SHOTS, { recursive: true });
mkdirSync(DEMO, { recursive: true });

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

/** Waits until the page's streamed content has arrived (no "Loading…" placeholders left). */
async function settled(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForFunction(() => !document.body.innerText.includes("Loading"), null, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(600);
}

async function shots(browser) {
  const plan = [
    ["home-phone-light", "/", PHONE, "light"],
    ["advice-desktop-light", `/advice/${AREA}`, DESKTOP, "light"],
    ["advice-phone-light", `/advice/${AREA}`, PHONE, "light"],
    ["advice-phone-dark", `/advice/${AREA}`, PHONE, "dark"],
    ["forecast-desktop-light", `/forecast/${AREA}`, DESKTOP, "light"],
    ["season-desktop-dark", `/season/${AREA}`, DESKTOP, "dark"],
    ["map-desktop-light", `/map/${AREA}`, DESKTOP, "light"],
    ["crops-phone-light", `/crops/${AREA}`, PHONE, "light"],
    ["market-phone-light", `/market/${AREA}`, PHONE, "light"],
    ["about-phone-light", "/about", PHONE, "light"],
  ];
  for (const [name, path, viewport, theme] of plan) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: "block" });
    await ctx.addInitScript((t) => localStorage.setItem("fp-theme", t), theme);
    const page = await ctx.newPage();
    await page.goto(base + path);
    await settled(page);
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
    await ctx.close();
    console.log(`${SHOTS}/${name}.png`);
  }

  // Offline: open the area, then reopen it without a connection.
  const ctx = await browser.newContext({ viewport: PHONE });
  const page = await ctx.newPage();
  await page.goto(base + "/");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
  await page.goto(`${base}/advice/${AREA}`);
  await settled(page);
  await page.waitForFunction(() => caches.match(location.href).then((r) => !!r), null, { timeout: 30_000 });
  await ctx.setOffline(true);
  await page.goto(`${base}/advice/${AREA}`);
  await page.getByTestId("offline-notice").waitFor();
  await page.getByRole("heading", { name: /Farm jobs this week/ }).waitFor();
  await page.screenshot({ path: join(SHOTS, "offline-phone-light.png") });
  console.log(`${SHOTS}/offline-phone-light.png`);
  await ctx.close();
}

async function walkthrough(browser) {
  const tmp = join(DEMO, "tmp");
  rmSync(tmp, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: PHONE, recordVideo: { dir: tmp, size: PHONE }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const pause = (ms = 1200) => page.waitForTimeout(ms);
  const scroll = async (steps = 4) => {
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, 420);
      await pause(900);
    }
  };
  const tab = async (name) => {
    await page.locator("nav").getByRole("link", { name, exact: true }).last().click();
    await settled(page);
    await pause();
  };

  await page.goto(base + "/");
  await settled(page);
  await pause(1500);
  const search = page.getByRole("combobox", { name: "Search for your area" });
  await search.click();
  await search.pressSequentially("Gatu", { delay: 180 });
  await page.getByRole("option").first().waitFor();
  await pause();
  await search.press("Enter");
  await page.waitForURL(/\/advice\//);
  await settled(page);
  await pause(1500);
  await scroll(6);

  for (const name of ["Forecast", "Season", "Market"]) {
    await tab(name);
    await scroll(3);
  }

  await tab("Ask");
  await page.getByRole("button", { name: "When should I plant beans?" }).click();
  await page.locator("[data-testid=ask-answer][data-state=done]").waitFor({ timeout: 60_000 });
  await pause(2500);

  await page.goto(base + "/about");
  await settled(page);
  await pause();
  await scroll(4);

  const video = page.video();
  await ctx.close();
  const file = join(DEMO, "farmpulse-walkthrough.webm");
  rmSync(file, { force: true });
  renameSync(await video.path(), file);
  rmSync(tmp, { recursive: true, force: true });
  console.log(file, readdirSync(DEMO));
}

const browser = await chromium.launch();
try {
  if (!process.argv.includes("--video-only")) await shots(browser);
  if (!process.argv.includes("--shots-only")) await walkthrough(browser);
} finally {
  await browser.close();
}
