// Sending one declared endpoint: build the path and body from the form, send,
// and route the answer to the right renderer (stream, media, JSON), with a
// ledger line for every call.

import { noteRecents } from "@/stores/recents";
import type { Body, EndpointSpec, Values } from "@/endpoints/types";
import { readValues } from "@/stores/forms";
import { pane, toneFor } from "@/stores/response";
import { curlFor, record, redact, responseHeaders, send, withTags } from "@/lib/http";
import { explain } from "@/lib/explain";
import { parseJson, pretty } from "@/lib/format";
import { renderStream } from "@/lib/stream";
import { followVideo, renderDirectFetch, renderImages, renderSpeech } from "@/lib/media";
import { connection } from "@/stores/connection";

export function buildBody(endpoint: EndpointSpec, values: Values): Body {
  const fields = endpoint.fields || [];
  const json = new Set(fields.filter((f) => f.type === "json").map((f) => f.name));
  // Fields that only address the resource belong in the path or query.
  const pathOnly = new Set(fields.filter((f) => f.pathOnly).map((f) => f.name));
  const body: Body = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined || pathOnly.has(key)) continue;
    body[key] = json.has(key) ? JSON.parse(String(value)) : value;
  }
  return endpoint.build ? endpoint.build(values, body) : body;
}

export async function run(endpoint: EndpointSpec): Promise<void> {
  const values = readValues(endpoint);
  const method = endpoint.method || "POST";
  let path: string;
  let body: Body | null = null;
  try {
    path = endpoint.path ? endpoint.path(values) : "/";
    if (method !== "GET" && method !== "DELETE") body = withTags(endpoint, buildBody(endpoint, values));
  } catch (error) {
    pane.reset();
    pane.write("err", "Request not sent", `Could not build the request: ${error}`);
    return;
  }

  const started = performance.now();
  pane.reset();
  pane.request({ method, path, body: body ? redact(body) : null, curl: curlFor(endpoint, path, body, method) });
  pane.write("pending", `${method} ${path} …`, "");
  const sentTags = (body && ((body.tags || body.metadata) as Record<string, string>)) || null;
  const elapsed = () => Math.round(performance.now() - started);

  // The artifact route answers with bytes, so it goes straight to the
  // progress-reporting reader.
  if (endpoint.media === "fetch") {
    try {
      await renderDirectFetch({ values, started });
    } catch (error) {
      pane.write("warn", `${method} ${path} failed`, String(error));
    }
    return;
  }

  try {
    const response = await send(endpoint, { path, body });
    const headers = responseHeaders(response);
    const streaming = (response.headers.get("content-type") || "").includes("text/event-stream");
    pane.result(response.status, elapsed());

    if (streaming && response.ok) {
      const done = endpoint.streamRender
        ? await endpoint.streamRender(response, started, { request: body })
        : await renderStream(response, started);
      record(endpoint, { path, status: response.status, body: done, ms: elapsed(), tags: sentTags, stream: true });
      return;
    }

    if (endpoint.media && response.ok) {
      const payload = (await response.json()) as Body;
      record(endpoint, { path, status: response.status, body: payload, ms: elapsed(), tags: sentTags });
      noteRecents(endpoint.id, payload, values);
      pane.chips(payload, headers);
      if (endpoint.media === "image") await renderImages(payload, { started });
      else if (endpoint.media === "video") await followVideo(payload, { endpoint, started, values });
      else if (endpoint.media === "speech") {
        const clip = await renderSpeech(payload, { started });
        const node = endpoint.afterMedia?.(payload, { ...clip, values });
        if (node) pane.extra(node);
      }
      return;
    }

    const text = await response.text();
    const parsed = parseJson<Body>(text);
    if (!endpoint.anonymous) record(endpoint, { path, status: response.status, body: parsed, ms: elapsed(), tags: sentTags });
    pane.result(response.status, elapsed());
    pane.write(toneFor(response.status), `${method} ${path} → HTTP ${response.status} (${elapsed()} ms)`, pretty(text));
    pane.hint(explain(response.status, text));
    pane.chips(parsed, headers);
    if (response.ok) noteRecents(endpoint.id, parsed, values);
    if (endpoint.after && response.ok && parsed) {
      const node = endpoint.after(parsed, { values, request: body });
      if (node) pane.extra(node);
    }
  } catch (error) {
    // Gateways before 1.45.2 admit GET and POST across origins, not PUT or
    // DELETE, so the browser's preflight fails before the request is sent.
    const blocked = method === "PUT" || method === "DELETE";
    pane.write("err", `${method} ${path} → ${blocked ? "refused by the browser (CORS)" : "network error"}`, String(error));
    pane.hint(
      blocked
        ? `This gateway's CORS policy does not allow ${method} from a page (gateways before 1.45.2 allow only GET and POST). ` +
            `${endpoint.admin ? "It is an operator route, called from an operator's shell with the admin key." : "It is an issuer route, which an application's backend calls."} ` +
            "The cURL tab has the same request for a shell."
        : `Is the service running at ${connection.base()}, and does its HTTP_CORS_ORIGINS admit ${location.origin}?`,
    );
  }
}
