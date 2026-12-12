import { events, parseBlock, redact } from "./http";

describe("parseBlock", () => {
  it("reads a named event with JSON data", () => {
    expect(parseBlock('event: chunk\ndata: {"text":"hi"}')).toEqual({ event: "chunk", data: { text: "hi" }, raw: '{"text":"hi"}' });
  });
  it("names unnamed frames message, as OpenAI sends them", () => {
    expect(parseBlock('data: {"id":1}')?.event).toBe("message");
  });
  it("keeps the [DONE] sentinel as a string", () => {
    expect(parseBlock("data: [DONE]")?.data).toBe("[DONE]");
  });
  it("reports a keepalive comment", () => {
    expect(parseBlock(": keepalive")).toEqual({ event: "comment", data: null, raw: "" });
  });
  it("joins multi-line data", () => {
    expect(parseBlock("data: a\ndata: b")?.data).toBe("a\nb");
  });
});

describe("events", () => {
  it("yields events split across arbitrary chunk boundaries", async () => {
    const text =
      'event: chunk\ndata: {"text":"Hel"}\n\n: keepalive\n\nevent: chunk\r\ndata: {"text":"lo"}\r\n\r\nevent: done\ndata: {}\n\n';
    const bytes = new TextEncoder().encode(text);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
        controller.close();
      },
    });
    const seen: string[] = [];
    for await (const e of events(new Response(stream))) seen.push(e.event);
    expect(seen).toEqual(["chunk", "comment", "chunk", "done"]);
  });
});

describe("redact", () => {
  it("shortens long base64 payloads and leaves the rest", () => {
    const out = redact({ audio_base64: "A".repeat(4096), prompt: "keep" });
    expect(out.audio_base64).toBe("<3 kB base64>");
    expect(out.prompt).toBe("keep");
  });
});
