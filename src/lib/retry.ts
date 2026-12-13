// One retry policy for what the console fetches on its own: catalogues,
// capabilities, model lists, and the code it loads on demand.
//
// It follows the usual rules (RFC 9110 §9.2.2, and the AWS and Google client
// guidance). Repeat only a request that is safe to repeat, and only for a
// failure that can clear by itself. Use exponential backoff and full jitter,
// and wait as long as Retry-After asks. A request sent with Send is never
// retried. A POST can cost money and is not safe to repeat, and the console is
// there to show the gateway's answer, a 429 included.

import { HttpError, kindOf } from "@/lib/errors";

/** Retries after the first attempt: three attempts in all. */
export const MAX_RETRIES = 2;
const BASE_MS = 500;
const CAP_MS = 5_000;
/** A Retry-After longer than this is reported rather than waited out. */
const MAX_WAIT_MS = 10_000;

/** Statuses that can clear by themselves: timeout, too early, rate limit, and a failing gateway or upstream. */
export const RETRYABLE_STATUS: ReadonlySet<number> = new Set([408, 425, 429, 500, 502, 503, 504]);

export function retryable(error: unknown): boolean {
  if (error instanceof HttpError) return RETRYABLE_STATUS.has(error.status) && (error.retryAfterMs ?? 0) <= MAX_WAIT_MS;
  const kind = kindOf(error);
  // A load failure is a dev server restarting or a dropped connection, as
  // often as not gone by the next attempt.
  return kind === "network" || kind === "load";
}

/** Retry-After when the server sent it, else full jitter: a random wait up to an exponential ceiling. */
export function retryDelay(attempt: number, error?: unknown): number {
  if (error instanceof HttpError && error.retryAfterMs !== null) return error.retryAfterMs;
  return Math.random() * Math.min(CAP_MS, BASE_MS * 2 ** attempt);
}

/** React Query's `retry`: `failureCount` is 0 after the first failure. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < MAX_RETRIES && retryable(error);
}

/** Runs `attempt`, repeating it on the policy above. Use it only for a request that is safe to repeat. */
export async function withRetry<T>(
  attempt: () => Promise<T>,
  { retries = MAX_RETRIES, signal }: { retries?: number; signal?: AbortSignal } = {},
): Promise<T> {
  for (let n = 0; ; n += 1) {
    try {
      return await attempt();
    } catch (error) {
      if (n >= retries || signal?.aborted || !retryable(error)) throw error;
      await wait(retryDelay(n, error), signal);
    }
  }
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}
