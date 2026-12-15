// Shared helpers for the FP-0.5 API spike. Run scripts with:
//   node --experimental-strip-types scripts/spike/<name>.ts
// Keys come from .env.local (same loader as Next.js). They are sent only to their own service and are
// never written to fixtures or logs.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env") as typeof import("@next/env");
loadEnvConfig(process.cwd(), false, { info() {}, error: console.error });

export const FIXTURES_DIR = join(process.cwd(), "src", "lib", "integrations", "__fixtures__");

/** Gatundu North, Kiambu — the spec's demo area, rounded to the 0.1° grid. */
export const DEMO_CELL = { lat: -1.0, lon: 36.9 } as const;

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set in .env.local`);
  return v;
}

/** Values that must never appear in a fixture. */
function secrets(): string[] {
  const out: string[] = [];
  for (const k of ["GEMINI_API_KEY", "HDX_APP_ID", "FIREBASE_PRIVATE_KEY", "CRON_SECRET", "IP_HASH_SALT"]) {
    const v = process.env[k];
    if (v && v.length > 8) out.push(v);
  }
  const hdx = process.env.HDX_APP_ID;
  if (hdx) {
    // The HDX identifier is base64("app:email"); the email must not leak either.
    const decoded = Buffer.from(hdx, "base64").toString("utf8");
    const email = decoded.split(":")[1];
    if (email) out.push(email);
  }
  return out;
}

/** Writes a fixture after checking it contains no secret. Returns its size in KB. */
export function saveFixture(file: string, content: string | object): number {
  const text = typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n";
  for (const s of secrets()) {
    if (text.includes(s)) throw new Error(`Refusing to save ${file}: it contains a secret value`);
  }
  mkdirSync(dirname(join(FIXTURES_DIR, file)), { recursive: true });
  writeFileSync(join(FIXTURES_DIR, file), text);
  return Math.round(Buffer.byteLength(text) / 102.4) / 10;
}

export type CallResult = { status: number; ms: number; bytes: number; headers: Headers; text: string };

/** fetch with timing and an 8 s default timeout (spec 2.5). Never logs the URL query or headers. */
export async function call(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<CallResult> {
  const t0 = performance.now();
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  return {
    status: res.status,
    ms: Math.round(performance.now() - t0),
    bytes: Buffer.byteLength(text),
    headers: res.headers,
    text,
  };
}

export function log(label: string, r: Pick<CallResult, "status" | "ms" | "bytes">, extra = "") {
  console.log(`${label}: HTTP ${r.status} · ${r.ms} ms · ${(r.bytes / 1024).toFixed(1)} KB${extra ? " · " + extra : ""}`);
}
