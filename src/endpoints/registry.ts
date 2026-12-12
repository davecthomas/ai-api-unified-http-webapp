// Endpoint declarations, grouped the way the gateway's capabilities are.
//
// Each entry declares its fields and the form is built from them, so a new
// field is a line here rather than new form code. The flags are documented
// on EndpointSpec in ./types.

import { lazy } from "react";
import { ENGINES, EMBED_ENGINES, shared, promptCache } from "./fields";
import type { Body, EndpointSpec, FileData, FieldSpec, Group, Values } from "./types";
import { costTable, offerGrantKey, offerUserToken } from "@/screens/access";
import { routeResult } from "@/screens/route";
import * as openai from "@/screens/openai";
import { cacheTables } from "@/screens/cache";
import { offerRoundTrip, speechCapabilities } from "@/screens/speech";
import { voiceSuggestions, formatSuggestions } from "@/lib/voice";

// The multi-call screens load when first opened, so the first paint carries
// only the shell and the generic form. The request pane shows a skeleton
// while one loads.
const Observability = lazy(() => import("@/screens/observability").then((m) => ({ default: m.Observability })));
const Conversation = lazy(() => import("@/screens/conversation").then((m) => ({ default: m.Conversation })));
const Classification = lazy(() => import("@/screens/classification").then((m) => ({ default: m.Classification })));
const Related = lazy(() => import("@/screens/related").then((m) => ({ default: m.Related })));
const Transcription = lazy(() => import("@/screens/transcription").then((m) => ({ default: m.Transcription })));
const SpeechToSpeech = lazy(() => import("@/screens/speech-to-speech").then((m) => ({ default: m.SpeechToSpeech })));

export const GROUPS: Group[] = [
  { id: "text", label: "Text" },
  { id: "batches", label: "Batches" },
  { id: "media", label: "Images & video" },
  { id: "voice", label: "Voice" },
  { id: "openai", label: "OpenAI-compatible" },
  { id: "spend", label: "Spend" },
  { id: "access", label: "Access" },
  { id: "service", label: "Service" },
];

// Rollup days are UTC, both ends included.
const isoDay = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

const ROUTER_EXAMPLE = JSON.stringify(
  {
    tiers: [
      {
        name: "easy",
        description: "A one-line answer, a lookup, or a small edit to one place.",
        candidates: [{ engine: "claude", model: "claude-haiku-5-5" }],
      },
      {
        name: "hard",
        description: "Multi-step reasoning, design across modules, or long careful work.",
        candidates: [
          { engine: "claude", model: "claude-opus-5-5" },
          { engine: "openai", model: "gpt-6.1-sol" },
        ],
      },
    ],
    default_tier: "easy",
    classifier: {
      engine: "google-gemini-decisions",
      model: "gemini-decision-1",
      fallbacks: [{ engine: "claude", model: "claude-haiku-5-5" }],
    },
  },
  null,
  2,
);

const PROFILE_EXAMPLE = JSON.stringify(
  {
    providers: { anthropic: { credential_ref: "user-42-anthropic" } },
    completions: { fallbacks: ["claude:claude-haiku-5-5"] },
    deny: ["claude:claude-opus-*"],
  },
  null,
  2,
);

const batchQuery = (values: Values) =>
  `?engine=${encodeURIComponent(String(values.engine))}` + (values.model ? `&model=${encodeURIComponent(String(values.model))}` : "");

const batchAddress: FieldSpec[] = [
  { name: "batch_id", type: "text", value: "", pathOnly: true },
  { name: "engine", type: "engine", options: ENGINES, value: "claude", pathOnly: true },
  { name: "model", type: "model", value: "", optional: true, pathOnly: true },
];

export const ENDPOINTS: EndpointSpec[] = [
  // --- Text ----------------------------------------------------------------
  {
    id: "completions",
    generate: { field: "prompt", ask: "Write one short, interesting question or instruction for a chat model, answerable in a paragraph." },
    group: "text",
    label: "POST /v1/completions",
    method: "POST",
    path: () => "/v1/completions",
    tags: true,
    profile: true,
    fields: [
      shared.engine(),
      shared.model(),
      { name: "prompt", type: "textarea", value: "Name three primary colors." },
      { name: "system_prompt", type: "text", value: "", optional: true },
      { name: "stream", type: "checkbox", value: false, hint: "SSE, rendered as it arrives" },
      {
        name: "attach",
        label: "attach files",
        type: "file",
        multiple: true,
        accept: "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/*,.md,.json,.xml,.csv",
        optional: true,
        hint: "images, PDF, or text; sent base64",
      },
      {
        name: "attach_artifact_id",
        type: "text",
        value: "",
        optional: true,
        hint: "an id from the images tab: no body weight, no re-upload",
      },
      shared.maxTokens(),
      shared.timeout(),
      shared.thinking(),
      shared.fallback(),
      shared.cache(),
    ],
    build(values, body) {
      const attachments: Record<string, unknown>[] = ((values.attach as FileData[] | null) || []).map((f) => ({
        mime_type: f.mime_type,
        data: f.data,
      }));
      if (values.attach_artifact_id) attachments.push({ artifact_id: values.attach_artifact_id });
      delete body.attach;
      delete body.attach_artifact_id;
      if (attachments.length) body.attachments = attachments;
      return promptCache(body);
    },
    note:
      "With stream checked the response is SSE and renders as it arrives; " +
      "max_response_tokens and request_timeout_seconds are refused with 400 " +
      "while streaming. Attachments work on both paths: generate an image on " +
      "the images tab, paste its artifact_id, and ask about it.",
  },
  {
    id: "structured",
    // The sample console's two structured examples, plus the default.
    presets: [
      {
        label: "Person",
        values: {
          prompt: "Extract the person: Jane Doe, age 34.",
          response_schema: {
            type: "object",
            properties: { name: { type: "string" }, age: { type: "integer" } },
            required: ["name", "age"],
          },
        },
      },
      {
        label: "Contact extraction",
        values: {
          prompt:
            "Extract the person's name, city, and profession from this text: 'Dr. Amara Okafor recently moved her cardiology practice to Lisbon.'",
          response_schema: {
            type: "object",
            properties: { name: { type: "string" }, city: { type: "string" }, profession: { type: "string" } },
            required: ["name", "city", "profession"],
          },
        },
      },
      {
        label: "Trip plan",
        values: {
          prompt:
            "Plan a three-day trip to Kyoto for someone who loves food and gardens. Respond with the destination, number of days, and one activity per day.",
          response_schema: {
            type: "object",
            properties: {
              destination: { type: "string" },
              days: { type: "integer" },
              activities: { type: "array", items: { type: "string" } },
            },
            required: ["destination", "days", "activities"],
          },
        },
      },
    ],
    generate: {
      field: "prompt",
      ask: "Write two or three sentences of realistic text that mention one person by full name and age, such as a news item or a note.",
    },
    group: "text",
    label: "POST /v1/structured",
    method: "POST",
    path: () => "/v1/structured",
    tags: true,
    profile: true,
    fields: [
      shared.engine(),
      shared.model(),
      { name: "prompt", type: "textarea", value: "Extract the person: Jane Doe, age 34." },
      {
        name: "response_schema",
        type: "json",
        value: JSON.stringify(
          {
            type: "object",
            properties: { name: { type: "string" }, age: { type: "integer" } },
            required: ["name", "age"],
          },
          null,
          2,
        ),
      },
      { name: "system_prompt", type: "text", value: "", optional: true, more: true },
      shared.maxTokens(),
      shared.temperature(),
      shared.thinking(),
      shared.timeout(),
      shared.retry(),
      shared.fallback(),
      shared.cache(),
    ],
    build: (_values, body) => promptCache(body),
    note:
      "data is null whenever finish_reason is not 'complete'. Read " +
      "finish_reason first, or a truncated answer looks like an empty one.",
  },
  {
    id: "conversation",
    group: "text",
    label: "POST /v1/conversations/turn",
    method: "POST",
    tags: true,
    profile: true,
    screen: Conversation,
  },
  {
    id: "embeddings",
    group: "text",
    label: "POST /v1/embeddings",
    method: "POST",
    path: () => "/v1/embeddings",
    tags: true,
    profile: true,
    fields: [
      { name: "engine", type: "engine", options: EMBED_ENGINES, value: "google-gemini" },
      { name: "model", type: "text", value: "", optional: true, placeholder: "engine default" },
      { name: "inputs", type: "lines", value: "hello world\nthe second input", hint: "one input per line" },
      {
        name: "input_type",
        type: "text",
        value: "",
        optional: true,
        more: true,
        hint: "query or document on Voyage; RETRIEVAL_QUERY / RETRIEVAL_DOCUMENT on Gemini. Forwarded unchanged",
      },
    ],
    note: "Index and search with the same input_type pairing: an index built " + "without it and searched with it returns worse matches.",
  },
  {
    id: "tokens",
    group: "text",
    label: "POST /v1/tokens/count",
    method: "POST",
    path: () => "/v1/tokens/count",
    tags: true,
    profile: true,
    fields: [shared.engine(), shared.model(), { name: "prompt", type: "textarea", value: "How many tokens is this sentence?" }],
  },

  {
    id: "route",
    group: "text",
    label: "POST /v1/route",
    method: "POST",
    path: () => "/v1/route",
    tags: true,
    profile: true,
    after: routeResult,
    fields: [
      {
        name: "prompt",
        type: "textarea",
        value: "Refactor the billing module so invoices, credits and refunds share one ledger, keeping the public API stable.",
      },
      {
        name: "router",
        type: "json",
        value: ROUTER_EXAMPLE,
        rows: 14,
        hint: "the shape of router in models.json; candidates are returned, never run",
      },
      {
        name: "provider_options",
        type: "json",
        value: "",
        optional: true,
        more: true,
        rows: 3,
        hint: 'e.g. {"route_floor": "hard"} or {"route": "easy"} to override',
      },
    ],
    note:
      "Classify only: the router's classifier places the prompt in a tier " +
      "and the answer names the tier's candidates without running them, so " +
      "a caller that runs models itself gets the routing decision alone. " +
      "usd_cost is what classifying cost. Send engine 'auto' on completions, " +
      "structured, or a turn to route and answer in one call instead.",
  },
  {
    id: "classification",
    group: "text",
    label: "Classification",
    method: "POST",
    tags: true,
    profile: true,
    screen: Classification,
  },
  {
    id: "related",
    group: "text",
    label: "Related & rank",
    method: "POST",
    tags: true,
    profile: true,
    screen: Related,
  },

  // --- Batches -------------------------------------------------------------
  {
    id: "batch-submit",
    group: "batches",
    label: "POST /v1/batches",
    method: "POST",
    path: () => "/v1/batches",
    tags: true,
    fields: [
      shared.engine(),
      shared.model(),
      {
        name: "requests",
        type: "json",
        value: JSON.stringify(
          [
            { custom_id: "row-1", prompt: "Classify as positive or negative: great." },
            { custom_id: "row-2", prompt: "Classify as positive or negative: awful." },
          ],
          null,
          2,
        ),
        hint: "custom_id unique per item; each may add system_prompt, max_response_tokens, prompt_cache",
      },
    ],
    note:
      "Batch runs at about half the interactive rate and returns in hours. " +
      "Copy the batch_id into the other batch tabs with the same engine, " +
      "because a batch lives in one provider's account. Tags ride on the " +
      "submission only.",
  },
  {
    id: "batch-status",
    group: "batches",
    label: "GET /v1/batches/{id}",
    method: "GET",
    path: (v) => `/v1/batches/${encodeURIComponent(String(v.batch_id ?? ""))}${batchQuery(v)}`,
    fields: batchAddress,
    note: "Results are available once status is 'ended'.",
  },
  {
    id: "batch-results",
    group: "batches",
    label: "GET /v1/batches/{id}/results",
    method: "GET",
    path: (v) => `/v1/batches/${encodeURIComponent(String(v.batch_id ?? ""))}/results${batchQuery(v)}`,
    fields: batchAddress,
    note:
      "Correlate by custom_id: providers return results in their own order. " +
      "An item can fail while the batch ends normally, so read each item's " +
      "status before its text.",
  },
  {
    id: "batch-cancel",
    group: "batches",
    label: "POST /v1/batches/{id}/cancel",
    method: "POST",
    path: (v) => `/v1/batches/${encodeURIComponent(String(v.batch_id ?? ""))}/cancel${batchQuery(v)}`,
    fields: batchAddress,
    note:
      "Cancellation is a request, not a guarantee. Items already processed " +
      "stay processed and billed, which is why the response carries counts.",
  },

  // --- Images & video ------------------------------------------------------
  {
    id: "images",
    generate: {
      field: "prompt",
      ask: "Write one vivid, concrete image-generation prompt of about 25 words: a subject, a setting, a style, and the light.",
    },
    group: "media",
    label: "POST /v1/images",
    method: "POST",
    path: () => "/v1/images",
    tags: true,
    profile: true,
    media: "image",
    fields: [
      { name: "prompt", type: "textarea", value: "A red bicycle against a white wall." },
      { name: "model", type: "text", value: "", optional: true, placeholder: "the deployment's images model" },
      { name: "num_images", type: "number", value: "1" },
      { name: "image_format", type: "select", options: ["png", "jpeg", "webp"], value: "png" },
      {
        name: "quality",
        type: "select",
        options: ["low", "medium", "high", "auto"],
        value: "medium",
        more: true,
        hint: "provider quality hint",
      },
      {
        name: "background",
        type: "select",
        options: ["auto", "transparent", "opaque"],
        value: "auto",
        more: true,
        hint: "provider background hint",
      },
      { name: "width", type: "number", value: "", optional: true, more: true },
      { name: "height", type: "number", value: "", optional: true, more: true },
    ],
    note:
      "The response carries references, not bytes. Each one is then fetched " +
      "with its own progress bar, drawn from Content-Length and nothing else.",
  },
  {
    id: "videos",
    generate: {
      field: "prompt",
      ask: "Write one short video-generation prompt of about 25 words describing a single continuous shot with camera movement.",
    },
    group: "media",
    label: "POST /v1/videos",
    method: "POST",
    path: () => "/v1/videos",
    tags: true,
    profile: true,
    media: "video",
    fields: [
      { name: "prompt", type: "textarea", value: "A sunset over calm water." },
      { name: "engine", type: "text", value: "", optional: true, placeholder: "the deployment's video engine" },
      { name: "model", type: "text", value: "", optional: true },
      { name: "duration_seconds", type: "number", value: "5", optional: true },
      { name: "aspect_ratio", type: "text", value: "", optional: true, more: true, placeholder: "16:9" },
      { name: "resolution", type: "text", value: "", optional: true, more: true, placeholder: "720p" },
      { name: "fps", type: "number", value: "", optional: true, more: true },
      { name: "seed", type: "number", value: "", optional: true, more: true },
      { name: "output_format", type: "select", options: ["mp4", "webm", "mov"], value: "mp4", more: true },
    ],
    note:
      "Video takes minutes, so it is a job. This page follows the progress " +
      "stream while it generates, then downloads with a second bar. The " +
      "first bar says 'estimated' when the provider reports no figure.",
  },
  {
    id: "artifact",
    group: "media",
    label: "GET /v1/artifacts/{id}",
    method: "GET",
    path: (v) => `/v1/artifacts/${encodeURIComponent(String(v.artifact_id ?? ""))}/content`,
    media: "fetch",
    fields: [
      { name: "artifact_id", type: "text", value: "", pathOnly: true },
      { name: "simulate_a_dropped_transfer", type: "checkbox", value: false },
    ],
    note:
      "Paste an artifact_id from an images, videos, or speech response. Tick " +
      "the box to abort halfway and resume with a Range request: generation " +
      "is already paid for, so a failed transfer must not repeat it.",
  },

  // --- Voice ---------------------------------------------------------------
  {
    id: "voices",
    group: "voice",
    label: "GET /v1/voices",
    method: "GET",
    profile: true,
    path: (v) => "/v1/voices" + (v.locale ? `?locale=${encodeURIComponent(String(v.locale ?? ""))}` : ""),
    fields: [
      {
        name: "locale",
        type: "text",
        value: "",
        optional: true,
        pathOnly: true,
        hint: "e.g. en-US; an engine can publish thousands of voices",
      },
    ],
    note:
      "Read capabilities before building a speech request: engines disagree " +
      "on streaming, emotion control, and SSML, and the ones that lack a " +
      "feature refuse it rather than ignoring it.",
  },
  {
    id: "speech",
    generate: { field: "text", ask: "Write two natural spoken sentences, the kind a voice assistant might say, under 40 words." },
    group: "voice",
    label: "POST /v1/speech",
    method: "POST",
    path: () => "/v1/speech",
    tags: true,
    profile: true,
    media: "speech",
    fields: [
      { name: "text", type: "textarea", value: "The quick brown fox jumps over the lazy dog." },
      { name: "voice_id", type: "text", value: "", optional: true, suggest: voiceSuggestions, hint: "suggestions from GET /v1/voices" },
      { name: "audio_format", type: "text", value: "mp3_24000", optional: true, suggest: formatSuggestions },
      { name: "speaking_rate", type: "number", value: "1.0", optional: true },
      {
        name: "emotion_prompt",
        type: "text",
        value: "",
        optional: true,
        more: true,
        hint: "refused with 400 where the engine has no emotion control",
      },
      { name: "use_ssml", type: "checkbox", value: false, more: true, hint: "refused where the engine reports no SSML" },
    ],
    afterMedia: offerRoundTrip,
    note:
      "The clip is stored like a generated image and fetched with the same " +
      "progress bar, then plays inline. Transcribe it back to see how much " +
      "of the text survives a trip through two engines.",
  },
  {
    id: "transcription-engines",
    group: "voice",
    label: "GET /v1/transcriptions/engines",
    method: "GET",
    profile: true,
    path: () => "/v1/transcriptions/engines",
    fields: [],
    note:
      "Every engine that transcribes, in the order the gateway tries them, " +
      "and which this caller has keys for. Under a model profile, an engine " +
      "the profile has no key for is not available.",
  },
  {
    id: "transcriptions",
    group: "voice",
    label: "POST /v1/transcriptions",
    method: "POST",
    tags: true,
    profile: true,
    screen: Transcription,
  },
  {
    id: "s2s-capabilities",
    group: "voice",
    label: "GET /v1/speech-to-speech/capabilities",
    method: "GET",
    profile: true,
    path: (v) => {
      const q = new URLSearchParams();
      if (v.engine) q.set("engine", String(v.engine));
      if (v.model) q.set("model", String(v.model));
      return `/v1/speech-to-speech/capabilities${q.toString() ? `?${q}` : ""}`;
    },
    after: speechCapabilities,
    fields: [
      {
        name: "engine",
        type: "engine",
        options: ["nova-sonic", "openai-realtime"],
        value: "",
        optional: true,
        pathOnly: true,
        hint: "omit for the deployment's",
      },
      { name: "model", type: "text", value: "", optional: true, pathOnly: true, placeholder: "the engine's default" },
    ],
    note:
      "Voices, sample rates, and features of a speech-to-speech model, read " +
      "from the library with no provider call and no credentials. With only " +
      "an engine, the answer is that engine's default model (gateway 1.45.3; " +
      "1.45.2 reported the deployment's own model). context_overflow_modes " +
      "and supports_image_input say what a session may choose and send.",
  },
  {
    id: "speech-to-speech",
    group: "voice",
    label: "WS /v1/speech-to-speech",
    method: "WS",
    tags: true,
    screen: SpeechToSpeech,
  },

  // --- OpenAI-compatible --------------------------------------------------
  {
    id: "openai-chat",
    group: "openai",
    label: "POST /openai/v1/chat/completions",
    method: "POST",
    path: () => "/openai/v1/chat/completions",
    tags: "metadata",
    profile: true,
    generate: { field: "message", ask: "Write one short, interesting question for a chat model, answerable in a paragraph." },
    streamRender: (response, started, { request }) => openai.renderStream(response, started, { kind: "chat", request }),
    after: openai.afterChat,
    fields: [
      {
        name: "model",
        type: "text",
        value: "claude:claude-haiku-5-5",
        suggest: () => openai.modelSuggestions("chat"),
        hint: "<engine>:<model>, a bare engine, or auto to route by difficulty",
      },
      { name: "system", type: "text", value: "", optional: true, hint: "a system message" },
      { name: "message", type: "textarea", value: "Explain in two sentences what an OpenAI-compatible endpoint lets a team do." },
      { name: "stream", type: "checkbox", value: true, hint: "OpenAI's chunk stream, ending with [DONE]" },
      { name: "include_usage", type: "checkbox", value: true, hint: "stream_options.include_usage: the usage chunk carries the outcome" },
      {
        name: "attach",
        label: "attach files",
        type: "file",
        multiple: true,
        accept: "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/*,.md,.json,.xml,.csv",
        optional: true,
        hint: "sent as image_url and file parts, data URLs",
      },
      { name: "max_completion_tokens", type: "number", value: null, optional: true, more: true },
      {
        name: "temperature",
        type: "number",
        value: null,
        optional: true,
        more: true,
        step: 0.1,
        hint: "0 to 2; the outcome says if the engine dropped it",
      },
      { name: "top_p", type: "number", value: null, optional: true, more: true, step: 0.05, hint: "sent on to engines that take it" },
      { name: "stop", type: "text", value: "", optional: true, more: true, hint: "a stop sequence" },
      { name: "seed", type: "number", value: null, optional: true, more: true, hint: "for engines that take one" },
      {
        name: "reasoning_effort",
        type: "select",
        options: [["", "(not sent)"], "minimal", "low", "medium", "high"],
        value: "",
        optional: true,
        more: true,
      },
      { name: "include_reasoning", type: "checkbox", value: false, more: true, hint: "reasoning_content, where the provider returns it" },
      { name: "user", type: "text", value: "", optional: true, more: true, hint: "attributes the call when no X-Caller-Id is sent" },
      {
        name: "response_format",
        type: "json",
        value: "",
        optional: true,
        more: true,
        hint: '{"type": "json_schema", "json_schema": {...}} — runs buffered, then sent as chunks',
      },
      { name: "tools", type: "json", value: "", optional: true, more: true, hint: "function tools, OpenAI's shape" },
      {
        name: "tool_choice",
        type: "text",
        value: "",
        optional: true,
        more: true,
        placeholder: "auto",
        hint: "auto, none, required (one tool only), or a function's name",
      },
    ],
    build: openai.buildChat,
    note:
      "OpenAI's request and response shapes, run through the same library calls as /v1/completions. " +
      "The Acting-as tags go as OpenAI metadata, which the gateway turns into tags. The answer carries " +
      "an ai_api_unified object beside OpenAI's fields: the engine and model that answered, and the cost.",
  },
  {
    id: "openai-responses",
    group: "openai",
    label: "POST /openai/v1/responses",
    method: "POST",
    path: () => "/openai/v1/responses",
    tags: "metadata",
    profile: true,
    streamRender: (response, started, { request }) => openai.renderStream(response, started, { kind: "responses", request }),
    after: openai.afterResponses,
    fields: [
      { name: "model", type: "text", value: "claude:claude-haiku-5-5", suggest: () => openai.modelSuggestions("chat") },
      { name: "instructions", type: "text", value: "Be brief.", optional: true },
      { name: "input", type: "textarea", value: "What are two good uses for a model router?" },
      { name: "stream", type: "checkbox", value: true, hint: "Responses events, ending with response.completed" },
      { name: "max_output_tokens", type: "number", value: null, optional: true, more: true },
      { name: "temperature", type: "number", value: null, optional: true, more: true, step: 0.1 },
      { name: "top_p", type: "number", value: null, optional: true, more: true, step: 0.05 },
      {
        name: "reasoning_effort",
        type: "select",
        options: [["", "(not sent)"], "minimal", "low", "medium", "high"],
        value: "",
        optional: true,
        more: true,
      },
      {
        name: "reasoning_summary",
        type: "checkbox",
        value: false,
        more: true,
        hint: 'reasoning: {"summary": "auto"} returns a reasoning item',
      },
      {
        name: "text_format",
        type: "json",
        value: "",
        optional: true,
        more: true,
        hint: 'text.format: {"type": "json_schema", "name": ..., "schema": {...}}',
      },
      { name: "tools", type: "json", value: "", optional: true, more: true, hint: "function tools only; built-in tools are a 400" },
      {
        name: "tool_choice",
        type: "text",
        value: "",
        optional: true,
        more: true,
        placeholder: "auto",
        hint: "auto, none, required (one tool only), or a function's name",
      },
      {
        name: "safety_identifier",
        type: "text",
        value: "",
        optional: true,
        more: true,
        hint: "OpenAI's name for user: attributes the call",
      },
    ],
    build: openai.buildResponses,
    note:
      "OpenAI's Responses API, which its SDKs and Agents SDK call by default. Each request is translated " +
      "to the chat route, so routing, profiles, fallbacks, and the outcome object all apply. Nothing is " +
      "stored: previous_response_id is a 400.",
  },
  {
    id: "openai-embeddings",
    group: "openai",
    label: "POST /openai/v1/embeddings",
    method: "POST",
    path: () => "/openai/v1/embeddings",
    profile: true,
    after: openai.afterEmbeddings,
    fields: [
      { name: "model", type: "text", value: "google-gemini", suggest: () => openai.modelSuggestions("embeddings") },
      { name: "input", type: "lines", value: "the cat sat on the mat\na feline rested on a rug" },
      { name: "encoding_format", type: "select", options: ["float", "base64"], value: "float" },
    ],
    build: openai.buildEmbeddings,
    note: "A string or a list of strings. Token arrays and dimensions are a 400: the engine's configured dimensions apply.",
  },
  {
    id: "openai-models",
    group: "openai",
    label: "GET /openai/v1/models",
    method: "GET",
    profile: true,
    path: () => "/openai/v1/models",
    after: openai.afterModels,
    fields: [],
    note:
      "Every id chat and embeddings accept: the configured models, auto, every engine bare, and " +
      "<engine>:<model> for each model the main engines name. Ids the deployment's allow and deny " +
      "lists refuse are left out.",
  },

  // --- Spend ---------------------------------------------------------------
  {
    id: "observability",
    group: "spend",
    label: "Observability",
    screen: Observability,
  },
  {
    id: "costs",
    issuer: true,
    group: "spend",
    label: "GET /v1/costs/summary",
    method: "GET",
    path: (v) => {
      const q = new URLSearchParams({ from: String(v.from), to: String(v.to), group_by: String(v.group_by) });
      for (const k of ["team", "project", "user"]) if (v[k]) q.set(k, String(v[k]));
      return `/v1/costs/summary?${q}`;
    },
    after: costTable,
    fields: [
      { name: "from", type: "text", value: isoDay(-30), pathOnly: true, hint: "YYYY-MM-DD, UTC" },
      { name: "to", type: "text", value: isoDay(), pathOnly: true },
      { name: "group_by", type: "select", options: ["user", "team", "project", "key", "model"], value: "project", pathOnly: true },
      { name: "team", type: "text", value: "", optional: true, pathOnly: true, more: true },
      { name: "project", type: "text", value: "", optional: true, pathOnly: true, more: true },
      { name: "user", type: "text", value: "", optional: true, pathOnly: true, more: true },
    ],
    note:
      "The gateway's own per-day spend counters, in Redis. An API key sees " +
      "only its own label's spend; an admin key sees every key. 503 " +
      "cost_rollup_unavailable means the gateway runs without HTTP_REDIS_URL.",
  },

  // --- Access --------------------------------------------------------------
  {
    id: "grant-issue",
    issuer: true,
    group: "access",
    label: "POST /v1/run-grants",
    method: "POST",
    path: () => "/v1/run-grants",
    tags: true,
    after: offerGrantKey,
    fields: [
      { name: "run_id", type: "text", value: "run-42" },
      shared.engine("claude"),
      shared.model(),
      { name: "spend_limit_usd", type: "text", value: "0.05", hint: "a decimal string; the run stops at it with 402" },
      { name: "ttl_seconds", type: "number", value: "900" },
      { name: "workflow_id", type: "text", value: "", optional: true, more: true },
      { name: "session_id", type: "text", value: "", optional: true, more: true },
      { name: "caller_id", type: "text", value: "", optional: true, more: true },
      { name: "profile_id", type: "text", value: "", optional: true, more: true, hint: "serve the run on a model profile's keys" },
    ],
    note:
      "The grant key lets an agent make turns for one run without holding " +
      "an API key: only POST /v1/conversations/turn opens, on the grant's " +
      "engine and model, until the spend limit, the TTL, or a revoke. The " +
      "Acting as tags become the grant's own and go on every turn's cost " +
      "event. Asking again for a live run_id with the same terms returns a " +
      "new key for the same grant.",
  },
  {
    id: "grant-read",
    issuer: true,
    group: "access",
    label: "GET /v1/run-grants/{id}",
    method: "GET",
    path: (v) => `/v1/run-grants/${encodeURIComponent(String(v.run_id ?? ""))}`,
    after: offerGrantKey,
    fields: [{ name: "run_id", type: "text", value: "run-42", pathOnly: true }],
    note: "The run's spend so far. An issuer sees only its own grants; another key's answers 404.",
  },
  {
    id: "grant-revoke",
    issuer: true,
    group: "access",
    label: "DELETE /v1/run-grants/{id}",
    method: "DELETE",
    path: (v) => `/v1/run-grants/${encodeURIComponent(String(v.run_id ?? ""))}`,
    fields: [{ name: "run_id", type: "text", value: "run-42", pathOnly: true }],
    note:
      "Ends the grant and every key it issued. Revoking twice is fine: the second answers revoked: false." +
      " Gateways before 1.45.2 do not admit DELETE across origins; there the browser refuses it and the page prints the curl command.",
  },
  {
    id: "user-token",
    issuer: true,
    group: "access",
    label: "POST /v1/user-tokens",
    method: "POST",
    path: () => "/v1/user-tokens",
    after: offerUserToken,
    fields: [
      { name: "user_id", type: "text", value: "user-42" },
      {
        name: "capabilities",
        type: "lines",
        value: "completions\nembeddings\nspeech",
        hint: "one per line: completions, embeddings, images, videos, speech, speech_to_speech",
      },
      {
        name: "models",
        type: "lines",
        value: "",
        optional: true,
        hint: "one per line: claude, claude:claude-haiku-5-5, auto; empty for any",
      },
      { name: "ttl_seconds", type: "number", value: "900", hint: "at most 3600" },
      { name: "profile_id", type: "text", value: "", optional: true, more: true },
    ],
    build(_values, body) {
      if (!Array.isArray(body.models) || !body.models.length) delete body.models;
      return body;
    },
    note:
      "What an application's backend hands a signed-in user's browser in " +
      "place of its API key. The gateway enforces the user, the " +
      "capabilities, the models, and the lifetime, whatever the browser " +
      "sends. Mint one, then switch the page onto it and watch a route " +
      "outside its capabilities answer 403.",
  },
  {
    id: "user-token-revoke",
    issuer: true,
    group: "access",
    label: "POST /v1/user-tokens/revoke",
    method: "POST",
    path: () => "/v1/user-tokens/revoke",
    fields: [{ name: "user_id", type: "text", value: "user-42" }],
    note: "Refuses every token this key minted for the user up to now. Needs Redis.",
  },
  {
    id: "profile-put",
    issuer: true,
    group: "access",
    label: "PUT /v1/model-profiles/{id}",
    method: "PUT",
    path: (v) => `/v1/model-profiles/${encodeURIComponent(String(v.profile_id ?? ""))}`,
    fields: [
      { name: "profile_id", type: "text", value: "user-42", pathOnly: true },
      {
        name: "document",
        type: "json",
        value: PROFILE_EXAMPLE,
        rows: 12,
        hint: "a models.json document naming each key by credential_ref",
      },
    ],
    build: (_values, body) => body.document as Body,
    note:
      "Registers a user's own provider keys by reference: the document " +
      "names a credential_ref per provider and never holds a key. The " +
      "gateway reads each key from its secret store when the profile is " +
      "registered and refuses a missing one with 424. Idempotent: the same " +
      "document returns the same content_hash. Set X-Model-Profile under " +
      "Acting as to run calls on it." +
      " Gateways before 1.45.2 do not admit PUT across origins; there the browser refuses it and the page prints the curl command.",
  },
  {
    id: "profile-get",
    issuer: true,
    group: "access",
    label: "GET /v1/model-profiles/{id}",
    method: "GET",
    path: (v) => `/v1/model-profiles/${encodeURIComponent(String(v.profile_id ?? ""))}`,
    fields: [{ name: "profile_id", type: "text", value: "user-42", pathOnly: true }],
    note: "A key sees only the profiles registered under its own label.",
  },
  {
    id: "profile-delete",
    issuer: true,
    group: "access",
    label: "DELETE /v1/model-profiles/{id}",
    method: "DELETE",
    path: (v) => `/v1/model-profiles/${encodeURIComponent(String(v.profile_id ?? ""))}`,
    fields: [{ name: "profile_id", type: "text", value: "user-42", pathOnly: true }],
    note:
      "A live run grant keeps the profile version it was issued with; revoke the grant to stop it." +
      " Gateways before 1.45.2 do not admit DELETE across origins; there the browser refuses it and the page prints the curl command.",
  },

  // --- Service -------------------------------------------------------------
  {
    id: "cache",
    admin: true,
    group: "service",
    label: "GET /v1/admin/cache",
    method: "GET",
    path: (v) => `/v1/admin/cache${v.limit ? `?limit=${v.limit}` : ""}`,
    after: cacheTables,
    fields: [{ name: "limit", type: "number", value: 100, optional: true, pathOnly: true, hint: "entries to list, up to 1000" }],
    note:
      "The response cache's counters and live entries, with the admin key. Send the same completion " +
      "twice, then look here: the second is a hit, costs $0, and reports what it saved.",
  },
  {
    id: "cache-clear",
    admin: true,
    group: "service",
    label: "DELETE /v1/admin/cache",
    method: "DELETE",
    path: (v) => `/v1/admin/cache${v.operation ? `?operation=${encodeURIComponent(String(v.operation ?? ""))}` : ""}`,
    fields: [
      {
        name: "operation",
        type: "select",
        options: [["", "(every operation)"], "completions", "structured_output", "conversation", "embeddings", "classification"],
        value: "",
        optional: true,
        pathOnly: true,
      },
    ],
    note:
      "Clears this worker's cache, or one operation's entries. Gateways before 1.45.2 do not admit " +
      "DELETE across origins; there the browser refuses it and the page prints the curl command, with $ADMIN_KEY.",
  },
  {
    id: "health",
    group: "service",
    label: "GET /healthz",
    method: "GET",
    path: () => "/healthz",
    anonymous: true,
    fields: [],
    note: "Public, so this proves the service answers without a key.",
  },
  {
    id: "readyz",
    group: "service",
    label: "GET /readyz",
    method: "GET",
    path: () => "/readyz",
    anonymous: true,
    fields: [],
    note:
      "Readiness, not liveness: 503 until startup finishes, and while a " +
      "configured Redis cannot be reached. 'not_configured' means the " +
      "deployment runs without Redis, so grants, profiles, user-token " +
      "revocation, and cost rollups answer 503.",
  },
  {
    id: "models",
    group: "service",
    label: "GET /v1/models",
    method: "GET",
    path: (v) => `/v1/models?engine=${encodeURIComponent(String(v.engine ?? ""))}`,
    fields: [{ name: "engine", type: "engine", options: ENGINES.filter((e) => e !== "auto"), value: "claude", pathOnly: true }],
    note:
      "engine is required: listing every engine would build a client per " +
      "engine on one request. 'models' is what the provider reports and " +
      "'catalog' is the library's registry; a model can be in one and not " +
      "the other.",
  },
];
