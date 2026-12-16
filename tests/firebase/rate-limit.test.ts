// FP-2.4: token bucket and daily limits per salted, hashed IP.
import { describe, expect, it, vi } from "vitest";
import { tooManyRequests } from "@/lib/api/too-many-requests";
import {
  checkRateLimit,
  clientIp,
  consume,
  deviceSubject,
  hashIp,
  nairobiDate,
  type RateState,
  type RateStore,
} from "@/lib/firebase/rate-limit";

const memoryStore = () => {
  const docs = new Map<string, { state: RateState; expireAt: Date }>();
  const store: RateStore = {
    transact: async (id, expireAt, update) => {
      const { next, result } = update(docs.get(id)?.state ?? null);
      docs.set(id, { state: next, expireAt });
      return result;
    },
  };
  return { docs, store };
};
const T = new Date("2026-12-16T09:00:00Z").getTime();

describe("hashed IP", () => {
  it("is stable within a day, changes with the day and the secret, and hides the IP", () => {
    const a = hashIp("203.0.113.7", "2026-12-16", "s");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp("203.0.113.7", "2026-12-16", "s")).toBe(a);
    expect(hashIp("203.0.113.7", "2026-12-17", "s")).not.toBe(a);
    expect(hashIp("203.0.113.7", "2026-12-16", "t")).not.toBe(a);
    expect(hashIp("203.0.113.8", "2026-12-16", "s")).not.toBe(a);
  });

  it("uses the Nairobi date (UTC+3)", () => {
    expect(nairobiDate(new Date("2026-12-16T20:59:00Z"))).toBe("2026-12-16");
    expect(nairobiDate(new Date("2026-12-16T21:00:00Z"))).toBe("2026-12-17");
  });

  it("reads the client IP from Vercel's headers", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("token bucket (weather: 60 an hour)", () => {
  it("allows 60 in a burst, then refills one a minute up to 60", () => {
    let state: RateState | null = null;
    for (let i = 0; i < 60; i++) {
      const step = consume("weather", state, T);
      expect(step.result).toEqual({ ok: true, remaining: 59 - i });
      state = step.next;
    }
    expect(consume("weather", state, T).result).toEqual({ ok: false, retryAfterS: 60 });
    expect(consume("weather", state, T + 30_000).result).toEqual({ ok: false, retryAfterS: 30 });
    expect(consume("weather", state, T + 60_000).result.ok).toBe(true);
    // After a quiet day the bucket is full again, not overfull.
    expect(consume("weather", state, T + 24 * 3600_000).result).toEqual({ ok: true, remaining: 59 });
  });
});

describe("daily limit (AI: 5 a day)", () => {
  it("allows 5 questions, then asks to come back after Nairobi midnight", () => {
    let state: RateState | null = null;
    for (let i = 0; i < 5; i++) {
      const step = consume("ask", state, T);
      expect(step.result).toEqual({ ok: true, remaining: 4 - i });
      state = step.next;
    }
    // 09:00 UTC is 12:00 in Nairobi: 12 hours to midnight.
    expect(consume("ask", state, T).result).toEqual({ ok: false, retryAfterS: 12 * 3600 });
  });

  it("has a friendly 429 message", async () => {
    const res = tooManyRequests({ ok: false, retryAfterS: 3600 }, "ask");
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("You have asked 5 questions today, the daily limit. Please ask again tomorrow.");
    const weather = await tooManyRequests({ ok: false, retryAfterS: 600 }, "weather").json();
    expect(weather.error).toBe("You have looked up the weather many times in the last hour. Please try again in 10 minutes.");
  });
});

describe("Ask limits per device and per network (FP-5.4, ADR 0011 §4)", () => {
  it("caps a network at 30 questions a day, or ASK_IP_DAILY_MAX", () => {
    let state: RateState | null = null;
    for (let i = 0; i < 30; i++) state = consume("askIp", state, T).next;
    expect(consume("askIp", state, T).result.ok).toBe(false);
    vi.stubEnv("ASK_IP_DAILY_MAX", "31");
    expect(consume("askIp", state, T).result).toEqual({ ok: true, remaining: 0 });
    vi.unstubAllEnvs();
  });

  it("counts a device apart from its network, under a hash of its ID", async () => {
    const { docs, store } = memoryStore();
    const now = new Date(T);
    const device = deviceSubject("7b0f6a1e-3c2d-4e5f-8a9b-0c1d2e3f4a5b");
    await checkRateLimit("askIp", "203.0.113.7", { store, secret: "s", now });
    await checkRateLimit("ask", device, { store, secret: "s", now });
    expect(docs.size).toBe(2);
    expect([...docs.keys()]).toContain(`2026-12-16_${hashIp(device, "2026-12-16", "s")}`);
    expect(JSON.stringify([...docs.entries()])).not.toContain("7b0f6a1e");
  });

  it("has its own message for a busy network", async () => {
    const res = tooManyRequests({ ok: false, retryAfterS: 3600 }, "askNetwork");
    expect((await res.json()).error).toBe("Many questions have come from your network today. Please ask again tomorrow.");
  });
});

describe("checkRateLimit", () => {
  it("keeps one document per visitor per day, expiring at the next Nairobi midnight", async () => {
    const { docs, store } = memoryStore();
    const now = new Date(T);
    await checkRateLimit("weather", "203.0.113.7", { store, secret: "s", now });
    await checkRateLimit("ask", "203.0.113.7", { store, secret: "s", now });
    expect(docs.size).toBe(1);
    const [[id, doc]] = [...docs];
    expect(id).toBe(`2026-12-16_${hashIp("203.0.113.7", "2026-12-16", "s")}`);
    expect(doc.state).toEqual({ weather: { tokens: 59, at: T }, ask: { count: 1 } });
    expect(doc.expireAt.toISOString()).toBe("2026-12-16T21:00:00.000Z");
  });

  it("fails open, with a log line, when the store is down", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store: RateStore = { transact: async () => Promise.reject(new Error("unavailable")) };
    await expect(checkRateLimit("weather", "203.0.113.7", { store, secret: "s" })).resolves.toMatchObject({ ok: true });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("fails closed when one visitor's requests contend for their document (a flood)", async () => {
    const aborted = Object.assign(new Error("10 ABORTED: Transaction lock timeout."), { code: 10 });
    const store: RateStore = { transact: async () => Promise.reject(aborted) };
    await expect(checkRateLimit("weather", "203.0.113.7", { store, secret: "s" })).resolves.toEqual({
      ok: false,
      retryAfterS: 5,
    });
  });
});
