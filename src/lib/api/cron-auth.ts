// Cron routes (spec 3.1): Vercel Cron sends "Authorization: Bearer ${CRON_SECRET}". Without a configured secret every
// call is refused, so the job can never be started by anyone else.
import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

export function isCronRequest(headers: Headers, secret = process.env.CRON_SECRET): boolean {
  if (!secret) return false;
  const given = headers.get("authorization") ?? "";
  // Compare digests: equal length, constant time.
  return timingSafeEqual(digest(given), digest(`Bearer ${secret}`));
}
