// Endpoint declarations, grouped the way the gateway's capabilities are.
//
// Each entry declares its fields and the form is built from them, so a new
// field is a line here rather than new form code. The flags that matter:
//
//   tags       send the "Acting as" tags in the body (or as OpenAI metadata)
//   profile    the route takes X-Model-Profile
//   anonymous  sent with no credential at all, to prove the route is public
//   admin      sent with the admin key instead of the client key
//   issuer     always sent with the API key, even while the page holds a
//              minted user token or grant key
//   media      how a 2xx body is rendered: image, video, speech, fetch
//   screen     a custom screen instead of the generic form (see screens/)
//   after      draws something richer than the JSON after a 2xx

import { observability } from "./screens/observability.js";
import { costTable, offerGrantKey, offerUserToken } from "./screens/access.js";

export const GROUPS = [
  { id: "text", label: "Text" },
  { id: "batches", label: "Batches" },
  { id: "media", label: "Images & video" },
  { id: "voice", label: "Voice" },
  { id: "spend", label: "Spend" },
  { id: "access", label: "Access" },
  { id: "service", label: "Service" },
];

export const ENGINES = [
  "claude", "openai", "openai-responses", "google-gemini", "bedrock", "auto",
];
const EMBED_ENGINES = ["google-gemini", "openai", "voyage"];
const THINKING = [["", "(deployment default)"], "off", "minimal", "low", "medium", "high", "max"];
const RETRY = [["", "(deployment default)"], "default", "none"];
const CACHE = [["", "off"], "default", "extended"];

// Fields several text routes share, so they read the same everywhere.
const shared = {
  engine: (value = "claude") => ({ name: "engine", type: "engine", options: ENGINES, value, hint: "auto routes by difficulty" }),
  model: (value = "claude-haiku-5-5") => ({ name: "model", type: "model", value, optional: true, hint: "suggestions come from the gateway's catalog" }),
  maxTokens: (value = "") => ({ name: "max_response_tokens", type: "number", value, optional: true, more: true }),
  timeout: () => ({ name: "request_timeout_seconds", type: "number", value: "", optional: true, more: true }),
  thinking: () => ({ name: "thinking", type: "select", options: THINKING, value: "", more: true, hint: "one level, mapped onto each provider's control" }),
  temperature: () => ({ name: "temperature", type: "number", value: "", optional: true, more: true, hint: "0 to 2; the response says whether the engine applied it" }),
  retry: () => ({ name: "retry_policy", type: "select", options: RETRY, value: "", more: true, hint: "none: one attempt, so a timeout reaches the fallback chain" }),
  fallback: () => ({ name: "fallback", type: "checkbox", value: true, more: true, hint: "untick when only the requested model will do" }),
  cache: () => ({ name: "prompt_cache", type: "select", options: CACHE, value: "", more: true, hint: "cache the system prompt and tools as a reusable prefix" }),
};

// prompt_cache travels as an object, but one select is all a reader needs.
export function promptCache(body) {
  if (body.prompt_cache) body.prompt_cache = { retention: body.prompt_cache };
  return body;
}

// Rollup days are UTC, both ends included.
const isoDay = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

const PROFILE_EXAMPLE = JSON.stringify(
  {
    providers: { anthropic: { credential_ref: "user-42-anthropic" } },
    completions: { fallbacks: ["claude:claude-haiku-5-5"] },
    deny: ["claude:claude-opus-*"],
  },
  null,
  2,
);

const batchQuery = (values) =>
  `?engine=${encodeURIComponent(values.engine)}` +
  (values.model ? `&model=${encodeURIComponent(values.model)}` : "");

const batchAddress = [
  { name: "batch_id", type: "text", value: "", pathOnly: true },
  { name: "engine", type: "engine", options: ENGINES, value: "claude", pathOnly: true },
  { name: "model", type: "model", value: "", optional: true, pathOnly: true },
];

export const ENDPOINTS = [
  // --- Text ----------------------------------------------------------------
  {
    id: "completions",
    group: "text",
    label: "POST /v1/completions",
    method: "POST",
    path: () => "/v1/completions",
    tags: true,
    profile: true,
    stream: "completion",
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
      { name: "attach_artifact_id", type: "text", value: "", optional: true, hint: "an id from the images tab: no body weight, no re-upload" },
      shared.maxTokens(),
      shared.timeout(),
      shared.thinking(),
      shared.fallback(),
      shared.cache(),
    ],
    build(values, body) {
      const attachments = (values.attach || []).map((f) => ({ mime_type: f.mime_type, data: f.data }));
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
    build: (values, body) => promptCache(body),
    note:
      "data is null whenever finish_reason is not 'complete'. Read " +
      "finish_reason first, or a truncated answer looks like an empty one.",
  },
  {
    id: "conversation",
    group: "text",
    label: "POST /v1/conversations/turn",
    method: "POST",
    path: () => "/v1/conversations/turn",
    tags: true,
    profile: true,
    conversation: true,
    stream: "turn",
    fields: [
      shared.engine(),
      shared.model(),
      { name: "system_prompt", type: "text", value: "You are terse." },
      { name: "message", type: "textarea", value: "My favorite color is teal. Reply OK." },
      { name: "stream", type: "checkbox", value: false, hint: "chunks as they arrive, then the whole turn" },
      shared.maxTokens("256"),
      shared.temperature(),
      shared.thinking(),
      { name: "include_thinking", type: "checkbox", value: false, more: true, hint: "return the model's reasoning as thinking_text" },
      shared.timeout(),
      shared.retry(),
      shared.fallback(),
      shared.cache(),
    ],
    note:
      "History lives in this page because the service is stateless. Send " +
      "once, then ask 'What is my favorite color?' to watch the token carry " +
      "context across turns.",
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
    note:
      "Index and search with the same input_type pairing: an index built " +
      "without it and searched with it returns worse matches.",
  },
  {
    id: "tokens",
    group: "text",
    label: "POST /v1/tokens/count",
    method: "POST",
    path: () => "/v1/tokens/count",
    tags: true,
    profile: true,
    fields: [
      shared.engine(),
      shared.model(),
      { name: "prompt", type: "textarea", value: "How many tokens is this sentence?" },
    ],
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
    path: (v) => `/v1/batches/${encodeURIComponent(v.batch_id)}${batchQuery(v)}`,
    fields: batchAddress,
    note: "Results are available once status is 'ended'.",
  },
  {
    id: "batch-results",
    group: "batches",
    label: "GET /v1/batches/{id}/results",
    method: "GET",
    path: (v) => `/v1/batches/${encodeURIComponent(v.batch_id)}/results${batchQuery(v)}`,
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
    path: (v) => `/v1/batches/${encodeURIComponent(v.batch_id)}/cancel${batchQuery(v)}`,
    fields: batchAddress,
    note:
      "Cancellation is a request, not a guarantee. Items already processed " +
      "stay processed and billed, which is why the response carries counts.",
  },

  // --- Images & video ------------------------------------------------------
  {
    id: "images",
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
      { name: "quality", type: "select", options: ["low", "medium", "high", "auto"], value: "medium", more: true, hint: "provider quality hint" },
      { name: "background", type: "select", options: ["auto", "transparent", "opaque"], value: "auto", more: true, hint: "provider background hint" },
      { name: "width", type: "number", value: "", optional: true, more: true },
      { name: "height", type: "number", value: "", optional: true, more: true },
    ],
    note:
      "The response carries references, not bytes. Each one is then fetched " +
      "with its own progress bar, drawn from Content-Length and nothing else.",
  },
  {
    id: "videos",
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
    path: (v) => `/v1/artifacts/${encodeURIComponent(v.artifact_id)}/content`,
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
    path: (v) => "/v1/voices" + (v.locale ? `?locale=${encodeURIComponent(v.locale)}` : ""),
    fields: [
      { name: "locale", type: "text", value: "", optional: true, pathOnly: true, hint: "e.g. en-US; an engine can publish thousands of voices" },
    ],
    note:
      "Read capabilities before building a speech request: engines disagree " +
      "on streaming, emotion control, and SSML, and the ones that lack a " +
      "feature refuse it rather than ignoring it.",
  },
  {
    id: "speech",
    group: "voice",
    label: "POST /v1/speech",
    method: "POST",
    path: () => "/v1/speech",
    tags: true,
    profile: true,
    media: "speech",
    fields: [
      { name: "text", type: "textarea", value: "The quick brown fox jumps over the lazy dog." },
      { name: "voice_id", type: "text", value: "", optional: true, hint: "from the voices tab" },
      { name: "audio_format", type: "text", value: "mp3_24000", optional: true },
      { name: "speaking_rate", type: "number", value: "1.0", optional: true },
      { name: "emotion_prompt", type: "text", value: "", optional: true, more: true, hint: "refused with 400 where the engine has no emotion control" },
      { name: "use_ssml", type: "checkbox", value: false, more: true, hint: "refused where the engine reports no SSML" },
    ],
    note:
      "The clip is stored like a generated image and fetched with the same " +
      "progress bar, then plays inline.",
  },

  // --- Spend ---------------------------------------------------------------
  {
    id: "observability",
    group: "spend",
    label: "Observability",
    screen: observability,
  },
  {
    id: "costs",
    issuer: true,
    group: "spend",
    label: "GET /v1/costs/summary",
    method: "GET",
    path: (v) => {
      const q = new URLSearchParams({ from: v.from, to: v.to, group_by: v.group_by });
      for (const k of ["team", "project", "user"]) if (v[k]) q.set(k, v[k]);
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
    path: (v) => `/v1/run-grants/${encodeURIComponent(v.run_id)}`,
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
    path: (v) => `/v1/run-grants/${encodeURIComponent(v.run_id)}`,
    fields: [{ name: "run_id", type: "text", value: "run-42", pathOnly: true }],
    note:
      "Ends the grant and every key it issued. Revoking twice is fine: the second answers revoked: false." +
      " Gateway 1.45.1 does not admit DELETE across origins, so the browser refuses it; the page prints the curl command instead.",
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
      { name: "models", type: "lines", value: "", optional: true, hint: "one per line: claude, claude:claude-haiku-5-5, auto; empty for any" },
      { name: "ttl_seconds", type: "number", value: "900", hint: "at most 3600" },
      { name: "profile_id", type: "text", value: "", optional: true, more: true },
    ],
    build(values, body) {
      if (!body.models || !body.models.length) delete body.models;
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
    path: (v) => `/v1/model-profiles/${encodeURIComponent(v.profile_id)}`,
    fields: [
      { name: "profile_id", type: "text", value: "user-42", pathOnly: true },
      { name: "document", type: "json", value: PROFILE_EXAMPLE, rows: 12, hint: "a models.json document naming each key by credential_ref" },
    ],
    build: (values, body) => body.document,
    note:
      "Registers a user's own provider keys by reference: the document " +
      "names a credential_ref per provider and never holds a key. The " +
      "gateway reads each key from its secret store when the profile is " +
      "registered and refuses a missing one with 424. Idempotent: the same " +
      "document returns the same content_hash. Set X-Model-Profile under " +
      "Acting as to run calls on it." +
      " Gateway 1.45.1 does not admit PUT across origins, so the browser refuses it; the page prints the curl command instead.",
  },
  {
    id: "profile-get",
    issuer: true,
    group: "access",
    label: "GET /v1/model-profiles/{id}",
    method: "GET",
    path: (v) => `/v1/model-profiles/${encodeURIComponent(v.profile_id)}`,
    fields: [{ name: "profile_id", type: "text", value: "user-42", pathOnly: true }],
    note: "A key sees only the profiles registered under its own label.",
  },
  {
    id: "profile-delete",
    issuer: true,
    group: "access",
    label: "DELETE /v1/model-profiles/{id}",
    method: "DELETE",
    path: (v) => `/v1/model-profiles/${encodeURIComponent(v.profile_id)}`,
    fields: [{ name: "profile_id", type: "text", value: "user-42", pathOnly: true }],
    note:
      "A live run grant keeps the profile version it was issued with; revoke the grant to stop it." +
      " Gateway 1.45.1 does not admit DELETE across origins, so the browser refuses it; the page prints the curl command instead.",
  },

  // --- Service -------------------------------------------------------------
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
    path: (v) => `/v1/models?engine=${encodeURIComponent(v.engine)}`,
    fields: [{ name: "engine", type: "engine", options: ENGINES.filter((e) => e !== "auto"), value: "claude", pathOnly: true }],
    note:
      "engine is required: listing every engine would build a client per " +
      "engine on one request. 'models' is what the provider reports and " +
      "'catalog' is the library's registry; a model can be in one and not " +
      "the other.",
  },
];
