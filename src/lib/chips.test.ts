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

  it("flags an unpriced model, fallbacks, and cache writes", () => {
    const chips = chipsFor({ usd_cost: null, served_by_fallback: true, usage: { cache_write_5m_tokens: 100 } });
    expect(chips.find((c) => c.text === "unpriced")?.tone).toBe("warn");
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

  it("says a tool, not the model, left the cost unpriced", () => {
    const chips = chipsFor({ usd_cost: null, builtin_tool_uses: { code_execution: 1 }, builtin_tool_usd: null });
    expect(chips.find((c) => c.text === "unpriced")?.title).toMatch(/built-in tool/);
  });

  it("is empty for a body that is not an object", () => {
    expect(chipsFor("plain text")).toEqual([]);
    expect(chipsFor(null)).toEqual([]);
  });
});
