import { ENDPOINTS } from "@/endpoints/registry";
import { CONVERSATION_FIELDS } from "@/screens/conversation";
import { useForms } from "@/stores/forms";
import { buildPayload, converse, DEFAULT_SYSTEM, resetHistory, useSession } from "./session";
import type { EndpointSpec } from "@/endpoints/types";

// The screen supplies the fields, as it does when it renders.
const conversation = { ...ENDPOINTS.find((e) => e.id === "conversation"), fields: [...CONVERSATION_FIELDS] } as EndpointSpec;

beforeEach(() => useForms.setState({ forms: {} }));

describe("a turn's body", () => {
  it("sends the form's system prompt", () => {
    expect(buildPayload(conversation, {}).system_prompt).toBe("You are terse.");
  });

  // The gateway requires system_prompt, and Bedrock refuses an empty one.
  it("sends the library's default when the system prompt is blank", () => {
    useForms.getState().setValue("conversation", "system_prompt", "  ");
    expect(buildPayload(conversation, {}).system_prompt).toBe(DEFAULT_SYSTEM);
  });

  it("lets an override's system prompt win", () => {
    expect(buildPayload(conversation, { system_prompt: "Use the tools." }).system_prompt).toBe("Use the tools.");
  });
});

describe("a stream that fails after text arrived", () => {
  const sse = (...frames: [string, object][]) =>
    new Response(frames.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(""), {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetHistory();
  });

  it("keeps the text, marks it cut off, and leaves it out of the history", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        sse(
          ["chunk", { text: "Teal is a " }],
          ["chunk", { text: "blue-green" }],
          ["error", { error: "provider_unavailable", detail: "the connection dropped", chunks_delivered: 2 }],
        ),
      ),
    );
    useForms.getState().setValues("conversation", { stream: true });
    await converse(conversation, { question: { text: "What is teal?", files: [] } });

    const { transcript, messages } = useSession.getState();
    const cut = transcript.find((e) => e.kind === "assistant");
    expect(cut).toMatchObject({ text: "Teal is a blue-green", cutOff: true, live: false });
    expect(transcript.at(-1)).toMatchObject({ kind: "error", text: expect.stringMatching(/provider_unavailable: the connection dropped/) });
    expect(messages).toEqual([]);
  });

  it("shows only the error when nothing arrived", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => sse(["error", { error: "provider_unavailable", detail: "down" }])),
    );
    useForms.getState().setValues("conversation", { stream: true });
    await converse(conversation, { question: { text: "Hi", files: [] } });
    expect(useSession.getState().transcript.map((e) => e.kind)).toEqual(["error"]);
  });
});
