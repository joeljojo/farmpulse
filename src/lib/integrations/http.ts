// Shared fetch for integration adapters (CLAUDE.md rule 5): timeout, retry on transient failures, Zod validation.
import "server-only";

import type { z } from "zod";

export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

export type FetchJsonOptions = {
  /** Per attempt. Default 8 s (spec 2.5). */
  timeoutMs?: number;
  /** Extra attempts after a network error, timeout, 429 or 5xx. Default 1. */
  retries?: number;
  /** Delay before retry n is n × backoffMs. Default 250 ms. */
  backoffMs?: number;
  init?: RequestInit;
  /** Injected in tests. */
  fetchImpl?: typeof fetch;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET (by default) a JSON URL and validate the body. Throws UpstreamError or a ZodError. */
export async function fetchJson<S extends z.ZodType>(
  url: string,
  schema: S,
  { timeoutMs = 8000, retries = 1, backoffMs = 250, init, fetchImpl = fetch }: FetchJsonOptions = {},
): Promise<z.infer<S>> {
  const host = new URL(url).host; // never put the query in errors or logs
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        throw new UpstreamError(`${host} answered ${res.status}`, res.status, retryable);
      }
      return schema.parse(await res.json());
    } catch (error) {
      const retryable =
        error instanceof UpstreamError
          ? error.retryable
          : error instanceof Error && (error.name === "TimeoutError" || error.name === "TypeError");
      if (!retryable || attempt >= retries) {
        if (error instanceof Error && error.name === "TimeoutError")
          throw new UpstreamError(`${host} timed out after ${timeoutMs} ms`, undefined, true);
        throw error;
      }
      await sleep(backoffMs * (attempt + 1));
    }
  }
}
