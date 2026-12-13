import type { EndpointSpec } from "./types";

// How each endpoint is named in the sidebar and the top bar. Each gets a short
// title for the nav, and one line saying what the tab does. The endpoint's own
// label ("POST /v1/completions") stays the route shown under the title.
//
// Kept apart from endpoints.js so that file stays about requests.

export const META: Record<string, [title: string, summary: string]> = {
  completions: ["Completions", "Buffered or streamed text, with files and artifacts attached"],
  structured: ["Structured output", "Schema-validated JSON; the schema is editable"],
  conversation: ["Conversation", "A chat with history kept in the page, and a tool loop it answers"],
  embeddings: ["Embeddings", "One vector per line of input"],
  tokens: ["Count tokens", "The provider's own token count for a prompt"],
  route: ["Route by difficulty", "Pick a difficulty tier for a prompt without answering it"],
  classification: ["Classification", "The sample's eleven cases, asked through /v1/structured; compare engines"],
  related: ["Related & rank", "Five related sentences ranked by cosine similarity, or two texts compared"],

  "batch-submit": ["Submit a batch", "Many prompts as one job, at batch pricing"],
  "batch-status": ["Batch status", "A batch's state and counts"],
  "batch-results": ["Batch results", "Per-request results, once the batch has ended"],
  "batch-cancel": ["Cancel a batch", "Ask the provider to stop a batch"],

  images: ["Images", "Generate images, then download each with a progress bar"],
  videos: ["Videos", "Start a video job, follow its progress, then download it"],
  artifact: ["Download an artifact", "Fetch stored media, optionally interrupted and resumed"],

  voices: ["Voices", "The voice catalogue and what each engine supports"],
  speech: ["Text to speech", "Synthesize speech, play it, and transcribe it back"],
  "transcription-engines": ["Transcription engines", "Engines that transcribe, and which this caller has keys for"],
  transcriptions: ["Speech to text", "Transcribe the microphone or a file, falling back across engines"],
  "s2s-capabilities": ["Speech-to-speech models", "A model's voices, rates, and features, before a session"],
  "speech-to-speech": ["Speech to speech", "A live spoken conversation with Nova Sonic or OpenAI Realtime"],

  "openai-chat": ["Chat completions", "OpenAI's chat shape, streamed or not, with files, tools, and auto routing"],
  "openai-responses": ["Responses", "OpenAI's Responses API, streamed as its named events"],
  "openai-embeddings": ["Embeddings", "OpenAI's embeddings shape, float or base64"],
  "openai-models": ["Models", "Every model id the two OpenAI routes accept, by engine"],

  observability: ["Observability", "Calls, errors, tokens, and spend by customer and project"],
  costs: ["Cost rollups", "The gateway's spend by user, team, project, key, or model"],

  "grant-issue": ["Issue a run grant", "A spend-capped key for one agent run"],
  "grant-read": ["Read a run grant", "A grant and what it has spent"],
  "grant-revoke": ["Revoke a run grant", "End a grant before it expires"],
  "user-token": ["Mint a user token", "A short-lived token for one end user, safe in a browser"],
  "user-token-revoke": ["Revoke user tokens", "End every token issued to one user"],
  "profile-put": ["Save a model profile", "Register a user's own provider keys"],
  "profile-get": ["Read a model profile", "A profile and its document"],
  "profile-delete": ["Delete a model profile", "Remove a profile and its keys"],

  cache: ["Response cache", "Hits, misses, savings, and live entries (admin key)"],
  "cache-clear": ["Clear the cache", "Drop every cached answer, or one operation's (admin key)"],
  health: ["Health", "Liveness and versions, sent with no key"],
  readyz: ["Readiness", "Startup finished, Redis reachable"],
  models: ["Model catalog", "Every model with its lifecycle and price"],
};

// "POST /v1/completions" → { method: "POST", path: "/v1/completions" }; a
// screen that makes several calls has no single route.
export function route(endpoint: EndpointSpec): { method: string; path: string } {
  const [first, ...rest] = String(endpoint.label || "").split(" ");
  if (/^(GET|POST|PUT|DELETE|PATCH|WS)$/.test(first)) return { method: first, path: rest.join(" ") };
  return { method: endpoint.id === "observability" ? "VIEW" : "FLOW", path: endpoint.label };
}

export function title(endpoint: EndpointSpec): string {
  return (META[endpoint.id] || [endpoint.label])[0];
}

export function summary(endpoint: EndpointSpec): string {
  return (META[endpoint.id] || [null, ""])[1];
}
