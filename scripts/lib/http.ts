/** fetch + zod with timeout, retries and exponential backoff. */
import type { z } from "zod";

export interface FetchJsonOptions {
  headers?: Record<string, string>;
  method?: "GET" | "POST";
  body?: string;
  timeoutMs?: number;
  retries?: number;
  /** Label used in error messages instead of the URL (URLs may contain API keys). */
  label: string;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson<T extends z.ZodType>(url: string, schema: T, opts: FetchJsonOptions): Promise<z.infer<T>> {
  const { retries = 4, timeoutMs = 60_000, label } = opts;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(Math.min(30_000, 1_000 * 2 ** attempt));
    try {
      const res = await fetch(url, {
        method: opts.method ?? "GET",
        headers: opts.headers,
        body: opts.body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const err = new HttpError(`${label}: HTTP ${res.status}`, res.status);
        // 4xx other than 429 will not get better by retrying.
        if (res.status >= 400 && res.status < 500 && res.status !== 429) throw err;
        lastError = err;
        continue;
      }
      const parsed = schema.safeParse(await res.json());
      if (!parsed.success) throw new Error(`${label}: unexpected response shape: ${parsed.error.message}`);
      return parsed.data;
    } catch (e) {
      if (e instanceof HttpError && e.status !== null && e.status < 500 && e.status !== 429) throw e;
      if (e instanceof Error && e.message.includes("unexpected response shape")) throw e;
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`${label}: request failed`);
}
