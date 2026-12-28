// Every request the console makes goes through here. Each one sends the
// same credential, attribution headers and tags, and gets a ledger line.

import { connection } from "@/stores/connection";
import { actingAs, type Tags } from "@/stores/context";
import { summarize, useLedger } from "@/stores/ledger";
import { parseJson } from "@/lib/format";
import { HttpError } from "@/lib/errors";
import type { Body, EndpointSpec } from "@/endpoints/types";

type Routing = Pick<EndpointSpec, "anonymous" | "admin" | "issuer" | "profile" | "tags" | "method" | "noPurpose"> & {
  id?: string;
  label?: string;
};

export function headersFor(endpoint: Routing, { json = false } = {}): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers["content-type"] = "application/json";
  if (endpoint.anonymous) return headers;

  // Issuer routes (grants, user tokens, profiles, rollups) belong to the
  // application. They always carry its API key, even while the console is
  // acting as a user token or grant key it minted.
  const token = endpoint.admin ? connection.adminKey() : endpoint.issuer ? connection.apiKey() : connection.bearer();
  if (token) headers.authorization = `Bearer ${token}`;
  if (endpoint.admin) return headers;

  Object.assign(headers, actingAs.headers());
  // A user token or grant key that sends X-Model-Profile is a 403: the
  // profile is the credential's, never the caller's to pick.
  const profile = actingAs.profile();
  if (endpoint.profile && profile && !connection.held()) headers["X-Model-Profile"] = profile;
  return headers;
}

// Tags go in the body on the native routes and as OpenAI `metadata` on the
// OpenAI-compatible ones, which is where gateway 1.45 reads them.
export function withTags<T extends Body | null>(endpoint: Routing, body: T): T {
  if (!body) return body;
  // A run grant attributes its turns from the tags it was issued with. The
  // gateway refuses a turn that sends one of those names again.
  const held = connection.held();
  if (held && held.kind === "run grant") return body;
  // Only the gateway's own API key may state what a call is for.
  const purpose = actingAs.purpose();
  if (purpose && !held && endpoint.tags === true && !endpoint.noPurpose && !body.purpose) body.purpose = purpose;
  const tags = actingAs.tags();
  if (!tags) return body;
  if (endpoint.tags === "metadata") {
    if (!body.metadata) body.metadata = Object.fromEntries(Object.entries(tags).map(([k, v]) => [k, String(v)]));
  } else if (endpoint.tags && !body.tags) {
    body.tags = tags;
  }
  return body;
}

export interface SendOptions {
  method?: string;
  path: string;
  body?: Body | null;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export function send(endpoint: Routing, { method, path, body, signal, headers = {} }: SendOptions): Promise<Response> {
  const hasBody = body !== undefined && body !== null;
  return fetch(connection.base() + path, {
    method: method || endpoint.method,
    headers: { ...headersFor(endpoint, { json: hasBody }), ...headers },
    body: hasBody ? JSON.stringify(body) : undefined,
    signal,
  });
}

/**
 * The JSON of a 2xx answer. Anything else throws an HttpError, which the
 * retry policy and the error text both read. A read that turned a failure
 * into an empty answer would be cached as one, and never asked again.
 */
export async function json<T>(response: Response): Promise<T> {
  if (!response.ok) throw await HttpError.from(response);
  return (await response.json()) as T;
}

const BASE64_KEYS = new Set(["data", "audio_base64", "file_data", "image_url", "audio"]);

// Base64 bodies are huge and unreadable; show their size instead.
export function redact<T>(body: T): T {
  return JSON.parse(
    JSON.stringify(body, (key, value) =>
      BASE64_KEYS.has(key) && typeof value === "string" && value.length > 200
        ? `<${Math.round((value.length * 3) / 4 / 1024)} kB base64>`
        : value,
    ),
  ) as T;
}

// The same request as a curl command. The key stays $KEY: a command lands in
// shell history.
export function curlFor(endpoint: Routing, path: string, body: Body | null, method = endpoint.method): string {
  const headers = headersFor(endpoint, { json: Boolean(body) });
  const lines = [`curl -X ${method} '${connection.base()}${path}'`];
  for (const [name, value] of Object.entries(headers)) {
    const shown = name === "authorization" ? (endpoint.admin ? "Bearer $ADMIN_KEY" : "Bearer $KEY") : value;
    lines.push(`  -H '${name}: ${shown}'`);
  }
  if (body) lines.push(`  -d '${JSON.stringify(redact(body)).replace(/'/g, "'\\''")}'`);
  return lines.join(" \\\n");
}

export interface ResponseHeaders {
  cost: string | null;
  limit: string | null;
  remaining: string | null;
  retryAfter: string | null;
  requestId: string | null;
}

export function responseHeaders(response: Response): ResponseHeaders {
  const get = (name: string) => response.headers.get(name);
  return {
    cost: get("x-ai-cost-usd"),
    limit: get("x-ratelimit-limit"),
    remaining: get("x-ratelimit-remaining"),
    retryAfter: get("retry-after"),
    requestId: get("x-request-id"),
  };
}

export interface RecordInput {
  path: string;
  status: number;
  body: unknown;
  ms: number;
  tags?: Tags | null;
  stream?: boolean;
}

export function record(endpoint: Pick<EndpointSpec, "id" | "label">, { path, status, body, ms, tags, stream = false }: RecordInput) {
  const summary = summarize(typeof body === "string" ? parseJson(body) : body);
  useLedger.getState().record({
    endpoint: endpoint.id,
    label: endpoint.label,
    path,
    status,
    ms,
    stream,
    customer_id: tags?.customer_id ?? null,
    project_name: tags?.project_name ?? null,
    tags: tags || null,
    ...summary,
  });
}

export interface SseEvent {
  event: string;
  data: unknown;
  raw: string;
}

// Server-sent events, read as they arrive. Comment lines (": keepalive") come
// out as event "comment", so a screen can show a quiet stream is alive.
// OpenAI's frames carry no event line and arrive as "message".
export async function* events(response: Response): AsyncGenerator<SseEvent> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || "";
    for (const block of blocks) {
      const parsed = parseBlock(block);
      if (parsed) yield parsed;
    }
  }
}

export function parseBlock(block: string): SseEvent | null {
  let event = "";
  const data: string[] = [];
  let comment = false;
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith(":")) comment = true;
    else if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  if (!event && !data.length) return comment ? { event: "comment", data: null, raw: "" } : null;
  const raw = data.join("\n");
  return { event: event || "message", data: raw === "[DONE]" ? raw : (parseJson(raw) ?? raw), raw };
}
