import { engineFor, offeredEngines, providerOf } from "./providers";
import { EMBED_ENGINES, ENGINES } from "@/endpoints/fields";
import { VIDEO_ENGINES } from "@/endpoints/examples";

const S2S = ["nova-sonic", "openai-realtime"];
const VIDEO = VIDEO_ENGINES.map((c) => c.value);

describe("one provider, an engine for each screen", () => {
  it("names OpenAI's engine for text, embeddings, and live speech", () => {
    expect(engineFor("openai", ENGINES)).toBe("openai");
    expect(engineFor("openai", EMBED_ENGINES)).toBe("openai");
    expect(engineFor("openai", S2S)).toBe("openai-realtime");
  });

  it("has no OpenAI video engine since Sora shut down, so Videos keeps its own", () => {
    expect(engineFor("openai", VIDEO)).toBeUndefined();
    expect(engineFor("google", VIDEO)).toBe("google-gemini");
  });

  it("prefers Bedrock itself over the model families it hosts", () => {
    expect(engineFor("bedrock", ENGINES)).toBe("bedrock");
    expect(engineFor("bedrock", S2S)).toBe("nova-sonic");
  });

  it("has nothing where a provider offers no engine", () => {
    expect(engineFor("anthropic", EMBED_ENGINES)).toBeUndefined();
    expect(engineFor("voyage", ENGINES)).toBeUndefined();
    expect(engineFor("", ENGINES)).toBeUndefined();
  });

  it("knows whose engine a token is", () => {
    expect(providerOf("nova-sonic")?.label).toBe("Amazon Bedrock");
    expect(providerOf("claude")?.label).toBe("Anthropic");
  });

  it("reads an engine field's offer from its options or its described choices", () => {
    expect(offeredEngines({ name: "engine", type: "engine", options: ["a", ["b", "B"]] })).toEqual(["a", "b"]);
    expect(offeredEngines({ name: "engine", type: "text", choices: VIDEO_ENGINES })).toEqual(VIDEO);
  });
});
