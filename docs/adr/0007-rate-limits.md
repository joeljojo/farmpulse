# 0007 — How anonymous rate limits work

Status: **Accepted** (FP-2.4). Follows spec 1.4 point 4, spec 3.2 (`IP_HASH_SALT`) and FP-2.4.

## Decisions

1. **The daily salt is derived, not rotated by hand.** Spec 3.2 calls `IP_HASH_SALT` a "daily-rotated salt", but
   nothing can change a Vercel environment variable every day on the free plan. So `IP_HASH_SALT` is a fixed
   secret, and the day's salt is `HMAC-SHA256(IP_HASH_SALT, "rate-limit:" + date)`. Each visitor is counted under
   `HMAC-SHA256(day salt, IP)`. The hash cannot be reversed without the secret, and the same IP gives unrelated
   hashes on different days. The raw IP is never stored or logged.
2. **A day is a Nairobi day** (UTC+3), so "5 questions a day" resets at midnight in Kenya.
3. **One document per visitor per day:** `rateLimits/{date}_{hash}`, holding the weather token bucket and the AI
   question count, updated in a Firestore transaction.
   - Weather: a token bucket of 60, refilling one a minute (60 an hour, with short bursts allowed).
   - AI: 5 a day. Phase 5's `/api/ask` calls `checkRateLimit("ask", …)`.
4. **When it cannot count:**
   - If Firestore is unreachable, or `IP_HASH_SALT` is missing in production, the request is **allowed** and the
     problem is logged, so an outage never locks visitors out.
   - If one visitor's requests contend for their own document (Firestore `ABORTED` or `RESOURCE_EXHAUSTED`), the
     request is **refused** with `Retry-After: 5`. This only happens when one visitor floods the API, and failing
     open there would let a flood skip the limit. Tests on the emulator showed 70 simultaneous transactions on
     one document time out.
5. **429 answers** carry a friendly message from `messages/en.json`, `Retry-After` and `Cache-Control: no-store`,
   so the CDN never serves one visitor's 429 to others.
6. **Which routes.** `/api/weather` is limited now, and `/api/ask` will be in Phase 5. `/api/places` and
   `/api/locate` are not: they touch no paid or limited service, the CDN caches their answers, and counting every
   search keystroke would spend Firestore's 20,000 free writes a day. Spec 1.5 says "every API route"; this is the
   exception, and Phase 6 can revisit it.

## Owner action

- Set `IP_HASH_SALT` on Vercel to a long random value (for example `openssl rand -base64 32`).
- So that rate-limit documents are deleted the next day (spec 2.7), turn on a **TTL policy** in the Firebase
  console: Firestore → TTL → collection group `rateLimits`, field `expireAt`. Each document's `expireAt` is the
  next Nairobi midnight. TTL deletes are free and count toward the normal delete quota.

## 7. Update (FP-5.4, ADR 0011 §4)

The AI limit is now **5 a day per device**, counted under the daily-salted hash of a random browser ID, plus **30 a
day per IP address** (`ASK_IP_DAILY_MAX` overrides it). Both are `daily` counters in the same `rateLimits` documents
and expire the same way.

Owner action: add TTL policies on the field `expireAt` for the collection groups `aiAnswers` (1 day) and
`aiFeedback` (90 days), as for `rateLimits`.
