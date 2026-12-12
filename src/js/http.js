// Every request this page makes goes through here, so each one gets the same
// credential, attribution headers, tags, and a line in the ledger.

import * as connection from "./connection.js";
import * as context from "./context.js";
import * as ledger from "./ledger.js";
import { parseJson } from "./dom.js";

export function headersFor(endpoint, { json = false } = {}) {
  const headers = {};
  if (json) headers["content-type"] = "application/json";
  if (endpoint.anonymous) return headers;

  // Issuer routes (grants, user tokens, profiles, rollups) belong to the
  // application, so they always go out with its API key, even while the page
  // is acting as a user token or a grant key it minted.
  const token = endpoint.admin
    ? connection.adminKey()
    : endpoint.issuer
      ? connection.apiKey()
      : connection.bearer();
  if (token) headers.authorization = `Bearer ${token}`;
  if (endpoint.admin) return headers;

  Object.assign(headers, context.attributionHeaders());
  // A user token or grant key that sends X-Model-Profile is a 403: the profile
  // is the token's or the grant's, never the caller's to pick.
  if (endpoint.profile && context.profile() && !connection.credential()) {
    headers["X-Model-Profile"] = context.profile();
  }
  return headers;
}

// Tags go in the body on the native routes and as OpenAI `metadata` on the
// OpenAI-compatible ones, which is where gateway 1.45 reads them.
export function withTags(endpoint, body) {
  const tags = context.tags();
  if (!body || !tags) return body;
  // A run grant attributes its own turns from the tags it was issued with,
  // and the gateway refuses a turn that sends one of those names again.
  const held = connection.credential();
  if (held && held.kind === "run grant") return body;
  if (endpoint.tags === "metadata") {
    if (!body.metadata) body.metadata = Object.fromEntries(
      Object.entries(tags).map(([k, v]) => [k, String(v)]),
    );
  } else if (endpoint.tags && !body.tags) {
    body.tags = tags;
  }
  return body;
}

export async function send(endpoint, { method, path, body, signal, headers = {} }) {
  const url = connection.base() + path;
  const options = {
    method: method || endpoint.method,
    headers: { ...headersFor(endpoint, { json: body !== undefined && body !== null }), ...headers },
    signal,
  };
  if (body !== undefined && body !== null) options.body = JSON.stringify(body);
  return fetch(url, options);
}

// Base64 bodies are huge and unreadable; show their size instead.
export function redact(body) {
  return JSON.parse(
    JSON.stringify(body, (key, value) =>
      (key === "data" || key === "audio_base64" || key === "file_data" || key === "image_url") &&
      typeof value === "string" &&
      value.length > 200
        ? `<${Math.round((value.length * 3) / 4 / 1024)} kB base64>`
        : value,
    ),
  );
}

// The same request as a curl command, for the routes a browser cannot send.
// The key is left as $KEY: a command lands in shell history.
export function curlFor(endpoint, path, body) {
  const headers = headersFor(endpoint, { json: Boolean(body) });
  const lines = [`curl -X ${endpoint.method} '${connection.base()}${path}'`];
  for (const [name, value] of Object.entries(headers)) {
    const shown = name === "authorization" ? (endpoint.admin ? "Bearer $ADMIN_KEY" : "Bearer $KEY") : value;
    lines.push(`  -H '${name}: ${shown}'`);
  }
  if (body) lines.push(`  -d '${JSON.stringify(body).replace(/'/g, "'\\''")}'`);
  return lines.join(" \\\n");
}

export function responseHeaders(response) {
  const get = (name) => response.headers.get(name);
  return {
    cost: get("x-ai-cost-usd"),
    limit: get("x-ratelimit-limit"),
    remaining: get("x-ratelimit-remaining"),
    retryAfter: get("retry-after"),
  };
}

export function record(endpoint, { path, status, body, ms, tags, stream = false }) {
  const summary = ledger.summarize(typeof body === "string" ? parseJson(body) : body);
  ledger.record({
    endpoint: endpoint.id,
    label: endpoint.label,
    path,
    status,
    ms,
    stream,
    customer_id: tags ? tags.customer_id ?? null : null,
    project_name: tags ? tags.project_name ?? null : null,
    tags: tags || null,
    ...summary,
  });
}

// Server-sent events, read as they arrive. Comment lines (": keepalive") are
// reported with event "comment" so a screen can show that a quiet stream is
// still alive. OpenAI's frames carry no event line and arrive as "message".
export async function* events(response) {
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
      let event = "";
      const data = [];
      let comment = false;
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith(":")) comment = true;
        else if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (!event && !data.length) {
        if (comment) yield { event: "comment", data: null, raw: "" };
        continue;
      }
      const raw = data.join("\n");
      yield { event: event || "message", data: raw === "[DONE]" ? raw : parseJson(raw) ?? raw, raw };
    }
  }
}
