// Anonymous rate limits (spec 1.4 point 4, FP-2.4). No accounts, no raw IPs: each visitor is counted under an
// HMAC-SHA256 of their IP address with a salt that changes every day, in rateLimits/{date}_{hash}, deleted after
// a day. The day's salt is itself derived from IP_HASH_SALT and the date, so it rotates without anyone changing
// the variable, and yesterday's hashes cannot be linked to today's.
import "server-only";

import { createHmac } from "node:crypto";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { z } from "zod";
import { getDb } from "./admin";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** Kenya is UTC+3 all year, so "today" for the daily limits is the Nairobi date. */
const NAIROBI_OFFSET_MS = 3 * HOUR_MS;

export const LIMITS = {
  /** Token bucket: 60 weather requests an hour, refilling one a minute. */
  weather: { kind: "bucket", capacity: 60, refillPerMs: 60 / HOUR_MS },
  /** 5 AI questions a day per device (spec 1.4, FP-5.4), counted under a hash of the browser's random device ID. */
  ask: { kind: "daily", max: 5 },
  /** A looser daily cap per IP address, so one script cannot invent device IDs (ADR 0007 §7). */
  askIp: { kind: "daily", max: 30 },
} as const;
export type LimitName = keyof typeof LIMITS;

const stateSchema = z.object({
  weather: z.object({ tokens: z.number(), at: z.number() }).optional(),
  ask: z.object({ count: z.number().int() }).optional(),
  askIp: z.object({ count: z.number().int() }).optional(),
});
export type RateState = z.infer<typeof stateSchema>;

export type RateDecision = { ok: true; remaining: number } | { ok: false; retryAfterS: number };

/** Read-modify-write of one rateLimits document, atomically. */
export type RateStore = {
  transact<T>(id: string, expireAt: Date, update: (prev: RateState | null) => { next: RateState; result: T }): Promise<T>;
};

export function firestoreRateStore(db: Firestore = getDb()): RateStore {
  return {
    transact: (id, expireAt, update) =>
      db.runTransaction(async (tx) => {
        const ref = db.collection("rateLimits").doc(id);
        const snap = await tx.get(ref);
        const parsed = stateSchema.safeParse(snap.data() ?? {});
        const { next, result } = update(snap.exists && parsed.success ? parsed.data : null);
        // expireAt lets a Firestore TTL policy delete the document the next day (docs/data-sources.md).
        tx.set(ref, { ...next, expireAt: Timestamp.fromDate(expireAt) });
        return result;
      }),
  };
}

/** The Nairobi calendar date, "YYYY-MM-DD". */
export function nairobiDate(now: Date): string {
  return new Date(now.getTime() + NAIROBI_OFFSET_MS).toISOString().slice(0, 10);
}

/** Start of the next Nairobi day. */
function nextNairobiMidnight(now: Date): Date {
  const start = Date.parse(`${nairobiDate(now)}T00:00:00Z`) - NAIROBI_OFFSET_MS;
  return new Date(start + DAY_MS);
}

/** HMAC-SHA256 of the IP (or device ID) under the day's salt. Neither is ever stored or logged. */
export function hashIp(ip: string, date: string, secret: string): string {
  const daySalt = createHmac("sha256", secret).update(`rate-limit:${date}`).digest();
  return createHmac("sha256", daySalt).update(ip).digest("hex");
}

/** What a device's questions are counted under: its random ID, kept apart from IP addresses. */
export const deviceSubject = (deviceId: string) => `device:${deviceId}`;

/** The per-IP question cap; ASK_IP_DAILY_MAX overrides it (local end-to-end tests share one address). */
function dailyMax(name: "ask" | "askIp"): number {
  if (name === "ask") return LIMITS.ask.max;
  const override = Number(process.env.ASK_IP_DAILY_MAX);
  return Number.isInteger(override) && override > 0 ? override : LIMITS.askIp.max;
}

/** The client's IP as Vercel reports it (first x-forwarded-for entry), or "unknown". */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/** Apply one request to the state. Pure, so the arithmetic is easy to test. */
export function consume(name: LimitName, prev: RateState | null, now: number): { next: RateState; result: RateDecision } {
  const state = prev ?? {};
  if (name === "weather") {
    const { capacity, refillPerMs } = LIMITS.weather;
    const last = state.weather ?? { tokens: capacity, at: now };
    const tokens = Math.min(capacity, last.tokens + Math.max(0, now - last.at) * refillPerMs);
    if (tokens >= 1) {
      return { next: { ...state, weather: { tokens: tokens - 1, at: now } }, result: { ok: true, remaining: Math.floor(tokens - 1) } };
    }
    const retryAfterS = Math.ceil((1 - tokens) / refillPerMs / 1000);
    return { next: { ...state, weather: { tokens, at: now } }, result: { ok: false, retryAfterS } };
  }
  const max = dailyMax(name);
  const count = state[name]?.count ?? 0;
  if (count < max) return { next: { ...state, [name]: { count: count + 1 } }, result: { ok: true, remaining: max - count - 1 } };
  const retryAfterS = Math.ceil((nextNairobiMidnight(new Date(now)).getTime() - now) / 1000);
  return { next: state, result: { ok: false, retryAfterS } };
}

export type RateLimitOptions = { now?: Date; store?: RateStore; secret?: string };

let warnedNoSalt = false;

function saltFromEnv(): string | null {
  const salt = process.env.IP_HASH_SALT;
  if (salt) return salt;
  // Outside production a fixed salt is fine: local data never leaves the emulator.
  if (process.env.NODE_ENV !== "production") return "farmpulse-dev-salt";
  return null;
}

/** gRPC codes for "too much contention on this document": a flood from one visitor, not an outage. */
const CONTENTION_CODES = new Set([8 /* RESOURCE_EXHAUSTED */, 10 /* ABORTED */]);
const CONTENTION_RETRY_S = 5;

/**
 * Count one request against a limit for this IP (or device subject). Fails open (allows the request) when IP_HASH_SALT is missing in
 * production or Firestore cannot be reached, so an outage never locks visitors out; both are logged. Contention on
 * the visitor's own document fails closed: it only happens when one visitor sends many requests at once.
 */
export async function checkRateLimit(
  name: LimitName,
  ip: string,
  { now = new Date(), store, secret = saltFromEnv() ?? undefined }: RateLimitOptions = {},
): Promise<RateDecision> {
  if (!secret) {
    if (!warnedNoSalt) console.error("IP_HASH_SALT is not set: rate limiting is off");
    warnedNoSalt = true;
    return { ok: true, remaining: Infinity };
  }
  const date = nairobiDate(now);
  const id = `${date}_${hashIp(ip, date, secret)}`;
  try {
    return await (store ?? firestoreRateStore()).transact(id, nextNairobiMidnight(now), (prev) =>
      consume(name, prev, now.getTime()),
    );
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (typeof code === "number" && CONTENTION_CODES.has(code)) return { ok: false, retryAfterS: CONTENTION_RETRY_S };
    console.warn("rate limit check failed; allowing the request", error instanceof Error ? error.message : error);
    return { ok: true, remaining: Infinity };
  }
}
