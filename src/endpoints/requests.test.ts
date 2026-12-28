// What the forms send: the fields that depend on each other, and the shapes
// that differ from the form's own.

import { ENDPOINTS } from "./registry";
import { buildBody } from "@/lib/runner";
import { withTags } from "@/lib/http";
import { dependents, readValues, useForms } from "@/stores/forms";
import { useActingAs } from "@/stores/context";
import { useConnection } from "@/stores/connection";
import type { Body } from "./types";

const endpoint = (id: string) => ENDPOINTS.find((e) => e.id === id)!;
function bodyOf(id: string, values: Record<string, unknown>): Body {
  useForms.setState({ forms: { [id]: values as never } });
  return buildBody(endpoint(id), readValues(endpoint(id)));
}
const file = { mime_type: "image/png", data: "AAAA", filename: "a.png", size: 3 };

describe("fields that apply only beside another", () => {
  it("sends the router's settings only with engine auto", () => {
    const held = { route: "hard", pin: "claude:claude-haiku-5-5", route_floor: "easy" };
    expect(bodyOf("structured", { engine: "auto", ...held })).toMatchObject(held);
    const direct = bodyOf("structured", { engine: "claude", ...held });
    for (const name of Object.keys(held)) expect(direct).not.toHaveProperty(name);
  });

  it("leaves the pin out while streaming, which the gateway refuses together", () => {
    expect(bodyOf("completions", { engine: "auto", pin: "claude:x", stream: true })).not.toHaveProperty("pin");
    expect(bodyOf("completions", { engine: "auto", pin: "claude:x", stream: false })).toHaveProperty("pin");
  });

  it("sends Veo's settings only with a Veo model, as booleans", () => {
    const held = { generate_audio: "false", seed: "7" };
    expect(bodyOf("videos", { model: "veo-3.1-generate-001", ...held })).toMatchObject({ generate_audio: false, seed: 7 });
    const omni = bodyOf("videos", { model: "gemini-omni-1.2-flash", ...held });
    expect(omni).not.toHaveProperty("generate_audio");
    expect(omni).not.toHaveProperty("seed");
  });

  it("empties the model and voice when the engine changes", () => {
    expect(dependents(endpoint("speech").fields!, "engine")).toEqual({ model: "", voice_id: "", voice_locale: "", audio_format: "" });
  });
});

describe("request shapes", () => {
  it("sends pictures as attachments with no file name", () => {
    const { image, reference_images } = bodyOf("videos", { image: [file], reference_images: [file, file] });
    expect(image).toEqual({ mime_type: "image/png", data: "AAAA" });
    expect(reference_images).toHaveLength(2);
    expect(bodyOf("embeddings-multimodal", { text: "x", attach: [file], attach_artifact_id: "abc" }).attachments).toEqual([
      { mime_type: "image/png", data: "AAAA" },
      { artifact_id: "abc" },
    ]);
  });

  it("sends a classifier's options and a dialogue's script as the route's own fields", () => {
    expect((bodyOf("classify-choice", {}).choices as Body[])[0]).toHaveProperty("value", "billing");
    const dialogue = bodyOf("speech-dialogue", {});
    expect(dialogue).toMatchObject({ engine: "google", speaker_voices: { Maya: "Kore", Leo: "Puck" } });
    expect(dialogue).not.toHaveProperty("script");
    expect(dialogue).not.toHaveProperty("voice_locale");
  });

  it("sends one voice to the speech route, and several to the dialogue route", () => {
    for (const [id, route] of [
      ["speech", "/v1/speech"],
      ["speech-stream", "/v1/speech/stream"],
    ]) {
      const { path, validate } = endpoint(id);
      const one = bodyOf(id, { voice_id: "Kore", emotion_prompt: "calm" });
      expect(one).toMatchObject({ text: expect.any(String), voice_id: "Kore", emotion_prompt: "calm" });
      for (const name of ["speakers", "script", "turns"]) expect(one).not.toHaveProperty(name);
      expect(path!({ speakers: "one" })).toBe(route);

      const several = bodyOf(id, { speakers: "several", engine: "google", voice_id: "Kore", emotion_prompt: "calm" });
      expect(several).toMatchObject({ engine: "google", speaker_voices: { Maya: "Kore", Leo: "Puck" } });
      for (const name of ["speakers", "script", "text", "voice_id", "emotion_prompt", "speaking_rate", "use_ssml"])
        expect(several).not.toHaveProperty(name);
      expect(path!({ speakers: "several" })).toBe(route.replace("/speech", "/speech/dialogue"));
      expect(validate!({ speakers: "several", script: "" })).toMatch(/at least one line/);
      expect(validate!({ speakers: "one" })).toBeNull();
    }
  });

  it("refuses options with no name, or the same name twice", () => {
    const check = (rows: object[]) => endpoint("classify-choice").validate!({ choices: JSON.stringify(rows) });
    expect(check([{ value: "a" }])).toMatch(/at least two/);
    expect(check([{ value: "a" }, { value: "" }])).toMatch(/needs a name/);
    expect(check([{ value: "a" }, { value: "a" }])).toMatch(/same name/);
    expect(check([{ value: "a" }, { value: "b" }])).toBeNull();
  });

  it("gives every router example candidates in each tier", () => {
    for (const { value } of endpoint("route").fields!.find((f) => f.name === "router")!.templates!) {
      const router = JSON.parse(value);
      const names = router.tiers.map((t: { name: string }) => t.name);
      expect(names).toContain(router.default_tier);
      for (const t of router.tiers) expect(t.candidates[0]).toEqual({ engine: expect.any(String), model: expect.any(String) });
    }
  });
});

describe("purpose", () => {
  afterEach(() => {
    useActingAs.setState({ purpose: "" });
    useConnection.setState({ held: null });
  });

  it("goes with the API key only, and never on a grant or OpenAI's routes", () => {
    useActingAs.setState({ purpose: "summarize_ticket" });
    expect(withTags(endpoint("completions"), {} as Body).purpose).toBe("summarize_ticket");
    expect(withTags(endpoint("grant-issue"), {} as Body)).not.toHaveProperty("purpose");
    expect(withTags(endpoint("openai-chat"), {} as Body)).not.toHaveProperty("purpose");
    useConnection.setState({ held: { kind: "user token" } as never });
    expect(withTags(endpoint("completions"), {} as Body)).not.toHaveProperty("purpose");
  });
});
