import {
  engineChoices,
  formatChoices,
  localeChoices,
  modelChoices,
  recentChoices,
  voiceChoices,
  voiceModelChoices,
  type VoiceCatalogue,
} from "./choices";
import { humanize } from "./format";

const catalogue: VoiceCatalogue = {
  engine: "openai",
  default_voice_id: "alloy",
  default_audio_format: "flac_24000",
  voices: [
    { voice_id: "alloy", voice_name: "Alloy", locale: "en-US", accent: "american", gender: "male" },
    { voice_id: "nova", voice_name: "Nova", locale: "en-US", accent: "american", gender: "female" },
    { voice_id: "amy", locale: "en-GB", gender: "female" },
  ],
  audio_formats: [
    { key: "mp3_24000", description: "MP3 - 24 kHz", sample_rate_hz: 24000 },
    { key: "flac_24000", description: "FLAC - 24 kHz", sample_rate_hz: 24000 },
    { key: "weird_8000", description: "Something else" },
  ],
};

describe("humanize", () => {
  it.each([
    ["voice_id", "Voice"],
    ["ttl_seconds", "TTL (seconds)"],
    ["spend_limit_usd", "Spend limit (USD)"],
    ["top_p", "Top P"],
    ["id", "ID"],
    ["max_response_tokens", "Max response tokens"],
  ])("%s reads %s", (name, label) => expect(humanize(name)).toBe(label));
});

describe("voiceChoices", () => {
  it("names each voice and says how it sounds", () => {
    const [alloy, , amy] = voiceChoices(catalogue);
    expect(alloy).toMatchObject({ value: "alloy", label: "Alloy", description: "Male · American", badges: ["default"] });
    expect(alloy.group).toMatch(/English/);
    // No voice_name: the ID, capitalised, is the best name there is.
    expect(amy).toMatchObject({ label: "Amy", description: "Female" });
  });
  it("is empty without a catalogue", () => expect(voiceChoices(null)).toEqual([]));
});

describe("voiceModelChoices", () => {
  const withModels: VoiceCatalogue = {
    ...catalogue,
    model: "tts-1-hd",
    default_model: "tts-1-hd",
    model_selectable: true,
    models: [
      {
        name: "tts-1-hd",
        display_name: "OpenAI High Definition TTS model",
        description: "Deprecated: OpenAI shuts it down on 2027-01-06. Highest quality; twice the price of tts-1.",
        is_default: true,
        capabilities: { supports_emotion_control: false, supports_ssml: false },
      },
      {
        name: "gpt-4o-mini-tts",
        display_name: "GPT-4o Mini TTS model",
        description: "Follows delivery instructions.",
        capabilities: { supports_emotion_control: true, supports_ssml: false },
      },
    ],
  };

  it("names each model in words, keeps the API name beside it, and marks what sets it apart", () => {
    const [hd, mini] = voiceModelChoices(withModels);
    expect(hd).toMatchObject({
      value: "tts-1-hd",
      label: "High Definition TTS",
      code: "tts-1-hd",
      description: "Highest quality; twice the price of tts-1.",
      badges: ["default", "retires 2027-01-06"],
    });
    expect(mini).toMatchObject({ label: "GPT-4o Mini TTS", description: "Follows delivery instructions.", badges: ["emotion"] });
  });

  it("offers nothing where the engine takes the model from the voice", () => {
    expect(voiceModelChoices({ ...withModels, model_selectable: false })).toEqual([]);
  });

  it("offers nothing from a gateway older than 1.46.0", () => expect(voiceModelChoices(catalogue)).toEqual([]));
});

describe("formatChoices", () => {
  it("describes the trade each codec makes and marks the default", () => {
    const [mp3, flac, weird] = formatChoices(catalogue);
    expect(mp3).toMatchObject({ label: "MP3 · 24 kHz", badges: ["compressed"] });
    expect(flac.badges).toEqual(["lossless", "default"]);
    expect(flac.description).toMatch(/Lossless/);
    expect(weird).toMatchObject({ label: "WEIRD · 8 kHz", description: "Something else" });
  });
});

describe("localeChoices", () => {
  it("counts voices per language", () => {
    const us = localeChoices(catalogue).find((c) => c.value === "en-US");
    expect(us?.badges).toEqual(["2 voices"]);
  });
});

describe("modelChoices", () => {
  const body = {
    catalog: [
      { model: "new", provider: "x", status: "active", pricing: { token_rates: { input_per_1m: "1.00", output_per_1m: "5.00" } } },
      { model: "old", provider: "x", status: "deprecated", sunset_date: "2027-01-01", recommended_replacement: "new" },
      { model: "gone", provider: "x", status: "retired" },
    ],
    models: ["new", "unlisted"],
  };
  it("prices current models, flags deprecated ones, and drops retired ones", () => {
    const choices = modelChoices(body);
    expect(choices.map((c) => c.value)).toEqual(["new", "old", "unlisted"]);
    expect(choices[0]).toMatchObject({ description: "$1 in · $5 out per 1M tokens", group: "Current" });
    expect(choices[1]).toMatchObject({ badges: ["shuts down 2027-01-01"], group: "Deprecated" });
    expect(choices[1].description).toMatch(/Replaced by new/);
    expect(choices[2].group).toBe("Not in the price list");
  });
});

describe("recentChoices", () => {
  it("keeps one kind, newest first as stored, with what it needs beside it", () => {
    const items = [
      { kind: "batch" as const, id: "b1", label: "claude · 2 rows", ts: Date.now(), fills: { engine: "claude", model: "" } },
      { kind: "artifact" as const, id: "a1", label: "image", ts: Date.now() },
    ];
    expect(recentChoices(items, "batch")).toEqual([
      expect.objectContaining({ value: "b1", label: "claude · 2 rows", fills: { engine: "claude", model: "" } }),
    ]);
  });
});

describe("engineChoices", () => {
  it("says what each engine is", () => {
    expect(engineChoices(["voyage", "made-up"])).toEqual([
      expect.objectContaining({ value: "voyage", description: expect.stringMatching(/Voyage/) }),
      { value: "made-up", label: "made-up", description: undefined },
    ]);
  });
});
