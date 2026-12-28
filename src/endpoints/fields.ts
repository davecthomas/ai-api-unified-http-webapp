// Field declarations several tabs share, so the same knob reads the same way
// wherever it appears. Kept apart from the registry so screens can use them
// without importing the endpoint list that imports the screens.

import type { Body, FieldSpec, FileData, Values, When } from "./types";
import {
  CACHE_CHOICES,
  PROVIDER_OPTIONS,
  RESPONSE_CACHE,
  RETRY_CHOICES,
  THINKING_CHOICES,
  TIER_NAMES,
  TIMEOUTS,
  TOKEN_LIMITS,
} from "./examples";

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
export const SPEECH_ENGINES = ["openai", "google", "azure", "elevenlabs"];
/** The engines with a model that streams speech or speaks a dialogue; a typed engine is tried as it is. */
export const SPEECH_STREAM_ENGINES = ["google"];
/** Decisions engines and Jev report calibrated probabilities; the rest are chat models asked the same question. */
export const DECISION_ENGINES = ["google-gemini-decisions", "openai-decisions", "jev"];
export const CLASSIFY_ENGINES = [...DECISION_ENGINES, "claude", "openai", "google-gemini", "bedrock"];

const ROUTED: readonly When[] = [{ field: "engine", test: /^auto$/ }];
export const ATTACHABLE = "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/*,.md,.json,.xml,.csv";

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
    follows: "engine",
    gate: {
      source: "voice-catalogue",
      flag: "model_selectable",
      hide: true,
      reason: "{engine} takes the model from the voice, so there is no model to choose.",
    },
    ...extra,
  }),
  /** Which engine speaks (gateway 3.6.0); its models, voices, and formats follow it. */
  speechEngine: (extra: Partial<FieldSpec> = {}): FieldSpec => ({
    name: "engine",
    type: "engine",
    options: SPEECH_ENGINES,
    value: "",
    optional: true,
    placeholder: "the deployment's voice engine",
    followsProvider: true,
    ...extra,
  }),
  voice: (extra: Partial<FieldSpec> = {}): FieldSpec => ({
    name: "voice_id",
    label: "Voice",
    type: "text",
    value: "",
    optional: true,
    source: "voices",
    display: "voices",
    follows: "engine",
    ...extra,
  }),
  audioFormat: (): FieldSpec => ({
    name: "audio_format",
    label: "Audio format & quality",
    type: "text",
    value: "mp3_24000",
    optional: true,
    source: "audio-formats",
    display: "cards",
    follows: "engine",
  }),
  /** Whose voices to list, where an engine publishes more than one page of them. */
  voiceLocale: (): FieldSpec => ({
    name: "voice_locale",
    label: "List voices for",
    type: "text",
    value: "",
    optional: true,
    pathOnly: true,
    more: true,
    source: "locales",
    follows: "engine",
    hint: "which language's voices the picker shows; not sent with the speech",
  }),
  classifyEngine: (): FieldSpec => ({
    name: "engine",
    type: "engine",
    options: CLASSIFY_ENGINES,
    value: "google-gemini-decisions",
    optional: true,
    placeholder: "the deployment's classifier",
    followsProvider: true,
    hint: "decisions engines report calibrated probabilities; a chat model answers without them",
  }),
  /** A model from the gateway's whole catalogue, for one capability. */
  catalogModel: (capability: string, extra: Partial<FieldSpec> = {}): FieldSpec => ({
    name: "model",
    type: "model",
    capability,
    value: "",
    optional: true,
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
  /** The gateway's own cache of whole answers; `cache` below is the provider's prefix cache. */
  responseCache: (): FieldSpec => ({
    name: "cache",
    label: "Response cache",
    type: "select",
    choices: RESPONSE_CACHE,
    optional: true,
    display: "segmented",
    value: "",
    more: true,
    hint: "off: a fresh answer every time; bypass: a fresh answer that replaces the stored one",
  }),
  /**
   * What steers the router (gateway 3.1.0). They act only on a routed call,
   * so they show, and are sent, only with engine auto.
   */
  routing: ({ limits = false }: { limits?: boolean } = {}): FieldSpec[] => [
    {
      name: "route",
      label: "Send to a tier",
      type: "text",
      value: "",
      optional: true,
      quick: TIER_NAMES,
      when: ROUTED,
      hint: "a tier of the deployment's router, by name; the classifier is not asked",
    },
    {
      name: "pin",
      label: "Pin a model",
      type: "text",
      value: "",
      optional: true,
      placeholder: "claude:claude-haiku-5-5",
      when: [...ROUTED, { field: "stream", test: /^(false)?$/ }],
      hint: "one of the router's own models, as engine:model; not with stream",
    },
    ...(limits
      ? ([
          {
            name: "route_floor",
            label: "Lowest tier",
            type: "text",
            value: "",
            optional: true,
            quick: TIER_NAMES,
            when: ROUTED,
            hint: "send the last turn's tier, so a short follow-up keeps its model",
          },
          {
            name: "route_ceiling",
            label: "Highest tier",
            type: "text",
            value: "",
            optional: true,
            quick: TIER_NAMES,
            when: ROUTED,
            hint: "a tier that fails does not move above it either",
          },
        ] satisfies FieldSpec[])
      : []),
  ],
  providerOptions: (): FieldSpec => ({
    name: "provider_options",
    label: "Provider settings",
    type: "json",
    value: "",
    optional: true,
    more: true,
    rows: 3,
    templates: PROVIDER_OPTIONS,
    hint: "sent to the provider as they are: top_p, top_k, seed, stop, stop_sequences, frequency_penalty, presence_penalty, parallel_tool_calls, truncation, verbosity",
  }),
  attach: (extra: Partial<FieldSpec> = {}): FieldSpec => ({
    name: "attach",
    label: "Attach files",
    type: "file",
    multiple: true,
    accept: ATTACHABLE,
    optional: true,
    hint: "images, PDF, or text; sent base64",
    ...extra,
  }),
  attachArtifact: (extra: Partial<FieldSpec> = {}): FieldSpec => ({
    name: "attach_artifact_id",
    type: "text",
    value: "",
    optional: true,
    hint: "an image, clip, or video this console generated: sent by reference, no re-upload",
    label: "Attach a generated file",
    source: "recent-artifacts",
    ...extra,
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

const inline = (f: FileData): Body => ({ mime_type: f.mime_type, data: f.data });

/** The attached files and the generated one as the gateway's `attachments`, in place of the form's own fields. */
export function withAttachments(values: Values, body: Body): Body {
  const attachments = ((values.attach as FileData[] | null) || []).map(inline);
  if (values.attach_artifact_id) attachments.push({ artifact_id: values.attach_artifact_id });
  delete body.attach;
  delete body.attach_artifact_id;
  if (attachments.length) body.attachments = attachments;
  return body;
}

/** One picked file as an attachment, or nothing. */
export function asAttachment(file: unknown): Body | undefined {
  return file ? inline(file as FileData) : undefined;
}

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
