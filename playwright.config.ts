import { defineConfig, devices } from "@playwright/test";

// Not 3000: avoids reusing an unrelated dev server already on that port.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Dev mode compiles each route on first request, which can take a while on this machine.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: { baseURL, trace: "retain-on-failure", navigationTimeout: 90_000 },
  projects: [
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: process.env.CI ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        // The Ask tests replay the recorded Gemini answer, and every test shares one IP address (ADR 0011 §4).
        env: { GEMINI_MOCK: "1", ASK_IP_DAILY_MAX: "10000" },
        timeout: 240_000,
      },
});
