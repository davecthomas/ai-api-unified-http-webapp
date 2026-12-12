import { buildChat, buildEmbeddings, buildResponses, snippetCode } from "./openai";

describe("OpenAI-compatible request builders", () => {
  it("builds a chat request with a named tool choice and image parts", () => {
    const out = buildChat(
      {
        model: "claude:claude-haiku-5-5",
        system: "Be brief.",
        message: "What is this?",
        stream: true,
        include_usage: true,
        temperature: 0,
        tool_choice: "get_weather",
        attach: [{ mime_type: "image/png", data: "AAAA", filename: "a.png", size: 3 }],
      },
      { tools: [{ type: "function" }] },
    );
    expect(out.messages).toEqual([
      { role: "system", content: "Be brief." },
      {
        role: "user",
        content: [
          { type: "text", text: "What is this?" },
          { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
        ],
      },
    ]);
    expect(out.stream_options).toEqual({ include_usage: true });
    expect(out.temperature).toBe(0);
    expect(out.tool_choice).toEqual({ type: "function", function: { name: "get_weather" } });
  });

  it("builds a Responses request in that API's shapes", () => {
    const out = buildResponses(
      { model: "openai", input: "hi", reasoning_effort: "low", reasoning_summary: true, tool_choice: "lookup" },
      { text_format: { type: "json_schema" } },
    );
    expect(out.reasoning).toEqual({ effort: "low", summary: "auto" });
    expect(out.text).toEqual({ format: { type: "json_schema" } });
    expect(out.tool_choice).toEqual({ type: "function", name: "lookup" });
  });

  it("sends one embedding input as a string, several as a list", () => {
    expect(buildEmbeddings({ model: "openai", input: ["a"] }).input).toBe("a");
    expect(buildEmbeddings({ model: "openai", input: ["a", "b"] }).input).toEqual(["a", "b"]);
  });

  it("writes Python literals in the SDK snippet", () => {
    const code = snippetCode("chat", { model: "auto", stream: true, include_reasoning: true, messages: [] });
    expect(code).toContain("stream=True,");
    expect(code).toContain('extra_body={"include_reasoning": True},');
    expect(code).toContain("client.chat.completions.create(");
    expect(code).not.toContain("local-dev-key");
  });
});
