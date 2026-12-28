import { describe as failure, errorDetail, failureLine, HttpError, kindOf, parseRetryAfter } from "./errors";

describe("kindOf", () => {
  it("knows each browser's wording for code that did not load", () => {
    expect(kindOf(new TypeError("Failed to fetch dynamically imported module: http://localhost:3000/src/screens/x.tsx"))).toBe("load");
    expect(kindOf(new TypeError("error loading dynamically imported module: http://localhost:3000/x.js"))).toBe("load");
    expect(kindOf(new TypeError("Importing a module script failed."))).toBe("load");
  });
  it("calls a worklet that failed to load a load failure, though the browser names it AbortError", () => {
    const error = new DOMException(
      "Failed to load worklet module script: http://localhost:3000/pcm-worklet.js (Network error)",
      "AbortError",
    );
    expect(kindOf(error)).toBe("load");
  });
  it("tells a stopped request from a network failure", () => {
    expect(kindOf(new DOMException("The user aborted a request.", "AbortError"))).toBe("aborted");
    expect(kindOf(new TypeError("Failed to fetch"))).toBe("network");
    expect(kindOf(new TypeError("NetworkError when attempting to fetch resource."))).toBe("network");
    expect(kindOf(new TypeError("Load failed"))).toBe("network");
  });
  it("leaves a programming error as other", () => {
    expect(kindOf(new TypeError("x is not a function"))).toBe("other");
  });
});

describe("errorDetail", () => {
  it("reads detail, error, or message, nested or not", () => {
    expect(errorDetail({ detail: "bad engine" })).toBe("bad engine");
    expect(errorDetail({ error: "rate_limited" })).toBe("rate_limited");
    expect(errorDetail({ detail: { error: "invalid_tags" } })).toBe("invalid_tags");
  });
  it("reads a 422's list as each field and what is wrong with it", () => {
    const detail = [
      { loc: ["body", "engine"], msg: "Field required", type: "missing" },
      { loc: ["body", "requests", 0, "prompt"], msg: "Input should be a valid string" },
    ];
    expect(errorDetail({ error: "invalid_request", detail })).toBe(
      "engine: Field required; requests.0.prompt: Input should be a valid string",
    );
    expect(errorDetail({ detail: [{ msg: "field required" }] })).toBe('{"msg":"field required"}');
  });
  it("gives nothing for a body with none of them", () => {
    expect(errorDetail({ ok: false })).toBe("");
    expect(errorDetail(null)).toBe("");
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("3")).toBe(3000);
    expect(parseRetryAfter("Wed, 21 Oct 2026 07:28:05 GMT", Date.parse("Wed, 21 Oct 2026 07:28:00 GMT"))).toBe(5000);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
  });
});

describe("HttpError", () => {
  it("keeps the status, the gateway's words, and Retry-After", async () => {
    const response = new Response(JSON.stringify({ detail: "slow down" }), {
      status: 429,
      headers: { "retry-after": "2", "x-request-id": "req_1" },
    });
    const error = await HttpError.from(response);
    expect(error.status).toBe(429);
    expect(error.message).toBe("HTTP 429: slow down");
    expect(error.retryAfterMs).toBe(2000);
    expect(error.requestId).toBe("req_1");
    expect(failure(error).hint).toMatch(/Rate limited/);
  });
});

describe("failureLine", () => {
  it("says what to do when the service does not answer", () => {
    expect(failureLine(new TypeError("Failed to fetch"))).toMatch(/^no answer from the service\. Is the service running at /);
  });
  it("names make serve when the page lost its dev server", () => {
    expect(failureLine(new TypeError("Failed to fetch dynamically imported module: x"))).toMatch(/make serve/);
  });
  it("says stopped for a stopped request", () => {
    expect(failureLine(new DOMException("aborted", "AbortError"))).toBe("stopped");
  });
});
