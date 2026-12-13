import { HttpError } from "./errors";
import { MAX_RETRIES, retryDelay, retryable, shouldRetry, withRetry } from "./retry";

const http = (status: number, retryAfterMs: number | null = null) => new HttpError(status, "", { retryAfterMs });

describe("retryable", () => {
  it("retries failures that can clear by themselves", () => {
    for (const status of [408, 429, 500, 502, 503, 504]) expect(retryable(http(status))).toBe(true);
    expect(retryable(new TypeError("Failed to fetch"))).toBe(true);
    expect(retryable(new TypeError("Failed to fetch dynamically imported module: x"))).toBe(true);
  });
  it("never retries a refusal, a stopped request, or a bug", () => {
    for (const status of [400, 401, 403, 404, 422]) expect(retryable(http(status))).toBe(false);
    expect(retryable(new DOMException("aborted", "AbortError"))).toBe(false);
    expect(retryable(new TypeError("x is not a function"))).toBe(false);
  });
  it("reports a long Retry-After rather than waiting it out", () => {
    expect(retryable(http(429, 60_000))).toBe(false);
  });
});

describe("retryDelay", () => {
  it("waits as long as Retry-After asks", () => {
    expect(retryDelay(0, http(503, 1500))).toBe(1500);
  });
  it("otherwise stays under an exponential ceiling", () => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const ms = retryDelay(attempt);
      expect(ms).toBeGreaterThanOrEqual(0);
      expect(ms).toBeLessThanOrEqual(Math.min(5000, 500 * 2 ** attempt));
    }
  });
});

describe("shouldRetry", () => {
  it("stops after MAX_RETRIES", () => {
    const error = new TypeError("Failed to fetch");
    expect(shouldRetry(0, error)).toBe(true);
    expect(shouldRetry(MAX_RETRIES, error)).toBe(false);
  });
});

describe("withRetry", () => {
  beforeEach(() => vi.spyOn(Math, "random").mockReturnValue(0));
  afterEach(() => vi.restoreAllMocks());

  it("succeeds after a transient failure", async () => {
    const attempt = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue("ok");
    await expect(withRetry(attempt)).resolves.toBe("ok");
    expect(attempt).toHaveBeenCalledTimes(2);
  });
  it("gives up after the last retry and throws the last error", async () => {
    const attempt = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(withRetry(attempt)).rejects.toThrow("Failed to fetch");
    expect(attempt).toHaveBeenCalledTimes(MAX_RETRIES + 1);
  });
  it("does not repeat a refusal", async () => {
    const attempt = vi.fn().mockRejectedValue(http(401));
    await expect(withRetry(attempt)).rejects.toBeInstanceOf(HttpError);
    expect(attempt).toHaveBeenCalledTimes(1);
  });
});
