// FP-6.1: the web app manifest and the "saved at" time on the offline bar (UAT-FP-16).
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { savedTime } from "@/components/offline/offline-notice";

describe("savedTime", () => {
  it("shows the day, month and 24-hour time in Kenya time", () => {
    // 19:50 UTC is 22:50 in Nairobi (UTC+3, no daylight saving).
    expect(savedTime(new Date("2026-12-16T19:50:00Z"))).toBe("16 Dec, 22:50");
    expect(savedTime(new Date("2026-12-31T21:05:00Z"))).toBe("1 Jan, 00:05");
  });
});

describe("manifest", () => {
  it("is installable: name, standalone display, start URL and 192/512 px icons with a maskable one", () => {
    const m = manifest();
    expect(m).toMatchObject({ name: "FarmPulse", short_name: "FarmPulse", display: "standalone", start_url: "/" });
    const icons = (m.icons ?? []).map((i) => `${i.sizes} ${i.purpose}`);
    expect(icons).toEqual(expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]));
  });
});
