import { chipsFor } from "./chips";

const texts = (body: unknown, headers = {}) => chipsFor(body, headers).map((c) => c.text);

describe("chipsFor", () => {
  it("names the engine and model, the cost, and the tokens", () => {
    const chips = chipsFor({
      engine: "claude",
      model: "claude-haiku-5-5",
      usd_cost: "0.0000317",
      usage: { input_tokens: 27, output_tokens: 58, total_tokens: 85 },
    });
    expect(chips.map((c) => c.text)).toEqual(["claude · claude-haiku-5-5", "$0.0000317", "85 tokens"]);
    expect(chips[1].tone).toBe("cost");
  });

  it("reads the OpenAI-compatible outcome object", () => {
    expect(
      texts({ model: "claude:claude-haiku-5-5", ai_api_unified: { engine: "claude", model: "claude-haiku-5-5", usd_cost: "0.0002" } }),
    ).toContain("claude · claude-haiku-5-5");
  });

  it("flags an unknown cost, fallbacks, and cache writes", () => {
    const chips = chipsFor({ usd_cost: null, served_by_fallback: true, usage: { cache_write_5m_tokens: 100 } });
    expect(chips.find((c) => c.text === "cost unknown")?.tone).toBe("warn");
    expect(chips.find((c) => c.text === "served by fallback")?.tone).toBe("warn");
    expect(chips.find((c) => c.text === "100 cache-write")?.tone).toBe("warn");
  });

  it("shows a separate total only when it differs from the cost", () => {
    expect(texts({ usd_cost: "0.01", usd_total: "0.01" })).not.toContain("total $0.01");
    expect(texts({ usd_cost: "0.01", usd_total: "0.02" })).toContain("total $0.02");
  });

  it("takes the cost and rate limit from headers", () => {
    expect(texts({}, { cost: "0.5", remaining: "598", limit: "600" })).toEqual(["$0.5", "rate 598/600 left"]);
  });

  it("counts built-in tool uses and shows their fee inside the cost", () => {
    expect(texts({ usd_cost: "0.0737", builtin_tool_uses: { web_search: 1, web_fetch: 2 }, builtin_tool_usd: "0.01" })).toEqual([
      "$0.0737",
      "Web search ×1, Web fetch ×2",
      "tools $0.01",
    ]);
  });

  it("says a tool, not the model, left the cost unknown", () => {
    const chips = chipsFor({ usd_cost: null, builtin_tool_uses: { code_execution: 1 }, builtin_tool_usd: null });
    expect(chips.find((c) => c.text === "cost unknown")?.title).toMatch(/built-in tool/);
  });

  it("shows free only when nothing was charged, and never for a missing cost", () => {
    expect(texts({ usd_cost: "0", usd_total: "0" })).toEqual(["$0"]);
    expect(texts({ usd_cost: null })).toEqual(["cost unknown"]);
    expect(texts({ model: "m", ai_api_unified: { model: "m", usd_cost: null } })).toEqual(["m", "cost unknown"]);
  });

  it("says nothing of cost while a job still runs", () => {
    expect(texts({ status: "queued", usd_cost: null })).toEqual([]);
    expect(texts({ status: "completed", usd_cost: null })).toEqual(["cost unknown"]);
  });

  it("says what a failed request cost", () => {
    expect(texts({ error: "provider_error", usd_total: "0" })).toEqual(["failed, no charge"]);
    expect(texts({ error: "structured_response_token_limit", usd_total: "0.002" })).toEqual(["failed, cost $0.002"]);
    expect(texts({ error: "provider_error", usd_total: null, unpriced_calls: 1 })).toEqual(["failed, cost unknown"]);
    expect(texts({ error: "invalid_request", detail: "x" })).toEqual([]);
  });

  it("splits the total into the router's classifier and what was wasted", () => {
    expect(texts({ usd_cost: "0.01", usd_total: "0.013", usd_wasted: "0.002", usd_classifier: "0.001" })).toEqual([
      "$0.01",
      "total $0.013",
      "$0.002 wasted",
      "classifier $0.001",
    ]);
  });

  it("names the pin, the router's confidence, and a thinking level that was changed", () => {
    expect(texts({ route_tier: "easy", route_method: "classifier", route_confidence: 0.934 })).toEqual(["tier easy (classifier, 93%)"]);
    expect(texts({ model_pin: "claude:claude-haiku-5-5" })).toEqual(["pinned claude:claude-haiku-5-5"]);
    expect(
      texts({ thinking: "high", thinking_resolution: { requested: "max", applied: "high", exact: false, reason: "unsupported_level" } }),
    ).toEqual(["thinking max → high"]);
    expect(texts({ thinking: "low", thinking_resolution: { requested: "low", applied: "low", exact: true } })).toEqual(["thinking low"]);
  });

  it("is empty for a body that is not an object", () => {
    expect(chipsFor("plain text")).toEqual([]);
    expect(chipsFor(null)).toEqual([]);
  });
});
