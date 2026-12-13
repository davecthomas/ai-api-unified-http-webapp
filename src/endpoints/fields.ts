// Field declarations several tabs share, so the same knob reads the same way
// wherever it appears. Kept apart from the registry so screens can use them
// without importing the endpoint list that imports the screens.

import type { Body, FieldSpec, Values } from "./types";
import { CACHE_CHOICES, RETRY_CHOICES, THINKING_CHOICES, TIMEOUTS, TOKEN_LIMITS } from "./examples";

// anthropic, mistral and llama are model families hosted on Bedrock, and take
// the Bedrock model ids; azure-openai needs a model (its deployment name).
export const ENGINES = [
  "claude",
  "openai",
  "openai-responses",
  "google-gemini",
  "bedrock",
  "azure-openai",
  "anthropic",
  "mistral",
  "llama",
  "auto",
];
export const EMBED_ENGINES = ["google-gemini", "openai", "voyage"];

export const shared = {
  /**
   * The speech model, from the voice catalogue (gateway 1.46.0). Left out
   * where the engine takes the model from the voice (Azure), which refuses
   * the field with 400.
   */
  speechModel: (extra: Partial<FieldSpec> = {}): FieldSpec => ({
    name: "model",
    label: "Speech model",
    type: "text",
    value: "",
    optional: true,
    source: "voice-models",
    display: "cards",
    gate: {
      source: "voice-catalogue",
      flag: "model_selectable",
      hide: true,
      reason: "{engine} takes the model from the voice, so there is no model to choose.",
    },
    ...extra,
  }),
  engine: (value = "claude"): FieldSpec => ({
    name: "engine",
    type: "engine",
    options: ENGINES,
    value,
    hint: "auto routes by difficulty",
    followsProvider: true,
  }),
  model: (value = "claude-haiku-5-5", defaultFor = "claude"): FieldSpec => ({
    name: "model",
    type: "model",
    value,
    defaultFor,
    optional: true,
    hint: "suggestions come from the gateway's catalog",
  }),
  maxTokens: (value = ""): FieldSpec => ({
    name: "max_response_tokens",
    type: "number",
    value,
    optional: true,
    more: true,
    quick: TOKEN_LIMITS,
  }),
  timeout: (): FieldSpec => ({ name: "request_timeout_seconds", type: "number", value: "", optional: true, more: true, quick: TIMEOUTS }),
  thinking: (): FieldSpec => ({
    name: "thinking",
    type: "select",
    choices: THINKING_CHOICES,
    optional: true,
    display: "segmented",
    value: "",
    more: true,
    hint: "one level, mapped onto each provider's control",
  }),
  temperature: (): FieldSpec => ({
    name: "temperature",
    type: "number",
    value: "",
    optional: true,
    more: true,
    range: { min: 0, max: 2, step: 0.1 },
    placeholder: "1",
    hint: "lower is steadier, higher is more varied; the response says whether the engine applied it",
  }),
  retry: (): FieldSpec => ({
    name: "retry_policy",
    type: "select",
    choices: RETRY_CHOICES,
    optional: true,
    display: "segmented",
    value: "",
    more: true,
    hint: "none: one attempt, so a timeout reaches the fallback chain",
  }),
  fallback: (): FieldSpec => ({
    name: "fallback",
    type: "checkbox",
    value: true,
    more: true,
    hint: "untick when only the requested model will do",
  }),
  cache: (): FieldSpec => ({
    name: "prompt_cache",
    type: "select",
    choices: CACHE_CHOICES,
    display: "cards",
    value: "",
    more: true,
    hint: "cache the system prompt and tools as a reusable prefix",
  }),
};

// prompt_cache travels as an object, but one select is all a reader needs.
export function promptCache(body: Body): Body {
  if (body.prompt_cache) body.prompt_cache = { retention: body.prompt_cache };
  return body;
}

// Drop the values a form left empty, so the gateway applies its defaults.
export function compact(values: Values, skip: string[] = []): Body {
  const out: Body = {};
  for (const [key, value] of Object.entries(values)) {
    if (skip.includes(key) || value === null || value === undefined) continue;
    out[key] = value;
  }
  return out;
}
