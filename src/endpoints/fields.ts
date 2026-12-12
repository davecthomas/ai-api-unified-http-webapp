// Field declarations several tabs share, so the same knob reads the same way
// wherever it appears. Kept apart from the registry so screens can use them
// without importing the endpoint list that imports the screens.

import type { Body, FieldSpec, Option, Values } from "./types";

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

const THINKING: Option[] = [["", "(deployment default)"], "off", "minimal", "low", "medium", "high", "max"];
const RETRY: Option[] = [["", "(deployment default)"], "default", "none"];
const CACHE: Option[] = [["", "off"], "default", "extended"];

export const shared = {
  engine: (value = "claude"): FieldSpec => ({ name: "engine", type: "engine", options: ENGINES, value, hint: "auto routes by difficulty" }),
  model: (value = "claude-haiku-5-5"): FieldSpec => ({
    name: "model",
    type: "model",
    value,
    optional: true,
    hint: "suggestions come from the gateway's catalog",
  }),
  maxTokens: (value = ""): FieldSpec => ({ name: "max_response_tokens", type: "number", value, optional: true, more: true }),
  timeout: (): FieldSpec => ({ name: "request_timeout_seconds", type: "number", value: "", optional: true, more: true }),
  thinking: (): FieldSpec => ({
    name: "thinking",
    type: "select",
    options: THINKING,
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
    hint: "0 to 2; the response says whether the engine applied it",
  }),
  retry: (): FieldSpec => ({
    name: "retry_policy",
    type: "select",
    options: RETRY,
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
    options: CACHE,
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
