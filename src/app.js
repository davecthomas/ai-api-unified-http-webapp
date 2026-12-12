// Browser console for ai-api-unified-http.
//
// Plain HTML and ES modules with no build step, served by `make serve` on
// port 3000 while the service runs on 8080 with CORS for this origin enabled.
//
// Versioned independently of the service. Keep VERSION in sync with the
// README title; nothing else records it. TARGET_GATEWAY in connection.js
// names the gateway version every tab was checked against.
//
// Endpoints are declared in js/endpoints.js and the form is built from each
// declaration. Screens that are more than one request (a tool loop, a live
// voice session, a comparison) live in js/screens/ and own their own layout.
//
// Two behaviors are worth knowing before reading further:
//
//   - Streams are read incrementally and rendered as they arrive. Buffering
//     the whole SSE body first would display a finished answer and prove
//     nothing about streaming.
//   - The conversation tab keeps history in the page, because the service is
//     stateless. It stores the returned conversation_token as the content of
//     an assistant message positioned where that turn happened, which is the
//     contract the service expects.

import { h, pretty, parseJson } from "./js/dom.js";
import * as connection from "./js/connection.js";
import * as context from "./js/context.js";
import * as form from "./js/form.js";
import * as http from "./js/http.js";
import * as pane from "./js/response.js";
import * as media from "./js/media.js";
import { GROUPS, ENDPOINTS } from "./js/endpoints.js";

// Keep in sync with the README title.
const VERSION = "1.6.0";

document.title = `ai-api-unified-http console ${VERSION}`;
document.getElementById("version").textContent = VERSION;

const els = {
  groups: document.getElementById("groups"),
  tabs: document.getElementById("tabs"),
  form: document.getElementById("form"),
};

const byId = new Map(ENDPOINTS.map((e) => [e.id, e]));
let active = byId.get(location.hash.slice(1)) || byId.get("completions");
let history = []; // conversation tab only

// --- Navigation --------------------------------------------------------------
//
// Two rows: the capability, then the endpoints in it. The selected endpoint
// is in the URL hash, so a reload lands on the same tab.

function select(endpoint) {
  active = endpoint;
  history_replace(endpoint.id);
  renderNav();
  // fresh: switching endpoints must not carry a value across. Field names
  // repeat between endpoints, so a Claude model would otherwise leak into the
  // embeddings tab.
  renderForm({ fresh: true });
}

function history_replace(id) {
  if (location.hash.slice(1) !== id) window.history.replaceState(null, "", `#${id}`);
}

function renderNav() {
  els.groups.replaceChildren(
    ...GROUPS.filter((g) => ENDPOINTS.some((e) => e.group === g.id)).map((group) =>
      h("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(group.id === active.group),
        text: group.label,
        onclick: () => select(ENDPOINTS.find((e) => e.group === group.id)),
      }),
    ),
  );
  els.tabs.replaceChildren(
    ...ENDPOINTS.filter((e) => e.group === active.group).map((endpoint) =>
      h("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(endpoint === active),
        text: endpoint.label,
        onclick: () => select(endpoint),
      }),
    ),
  );
}

window.addEventListener("hashchange", () => {
  const next = byId.get(location.hash.slice(1));
  if (next && next !== active) select(next);
});

// --- Form --------------------------------------------------------------------

// Re-rendering rebuilds inputs from the declarations, which would throw away
// whatever the user typed. Current values are carried across instead, so
// sending a turn does not reset the engine or model that was chosen.
function renderForm(options = {}) {
  const carried = options.fresh ? {} : form.snapshot(active.fields || []);
  els.form.replaceChildren();

  if (active.screen) {
    active.screen(els.form, { endpoint: active, rerender: () => renderForm() });
    return;
  }

  form.renderFields(els.form, active.fields, { values: carried });

  if (active.note) els.form.append(h("p", { class: "note", text: active.note }));

  const send = h("button", {
    type: "button",
    text: `Send ${active.method} ${active.label.split(" ")[1]}`,
  });
  send.onclick = () => run(send);
  const actions = h("div", { class: "actions" }, send);

  if (active.conversation) {
    actions.append(
      h("button", {
        type: "button",
        class: "secondary",
        text: `Reset history (${history.length} messages)`,
        onclick: () => {
          history = [];
          renderForm();
          pane.write("muted", "Conversation history cleared.", "");
        },
      }),
    );
  }
  els.form.append(actions);
}

// --- Request -----------------------------------------------------------------

function buildBody(endpoint, values) {
  if (endpoint.conversation) {
    // The service holds no state, so the full history travels every turn.
    // The previous turn's token sits where that turn happened, which is why
    // this page tracks position instead of letting the service append.
    const messages = [...history];
    if (values.message) messages.push({ role: "user", content: values.message });
    const body = { messages };
    for (const [key, value] of Object.entries(values)) {
      if (key === "message" || value === null || value === undefined) continue;
      body[key] = value;
    }
    if (body.prompt_cache) body.prompt_cache = { retention: body.prompt_cache };
    return body;
  }

  const fields = endpoint.fields || [];
  const json = new Set(fields.filter((f) => f.type === "json").map((f) => f.name));
  // Some fields only address the resource (a batch id, the engine holding
  // it) and belong in the path or query string rather than in the body.
  const pathOnly = new Set(fields.filter((f) => f.pathOnly).map((f) => f.name));

  const body = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;
    if (pathOnly.has(key)) continue;
    body[key] = json.has(key) ? JSON.parse(value) : value;
  }
  return endpoint.build ? endpoint.build(values, body) : body;
}

async function run(button) {
  const endpoint = active;
  const values = form.readFields(endpoint.fields);

  let path;
  let body = null;
  try {
    path = endpoint.path(values);
    if (endpoint.method !== "GET" && endpoint.method !== "DELETE") {
      body = http.withTags(endpoint, buildBody(endpoint, values));
    }
  } catch (error) {
    pane.write("err", "Request not sent", `Could not build the request: ${error}`);
    return;
  }

  button.disabled = true;
  const started = performance.now();
  pane.reset();
  pane.write("muted", `${endpoint.method} ${path} …`, body ? `request body:\n${pretty(redact(body))}` : "");
  const sentTags = body && (body.tags || body.metadata) ? (body.tags || body.metadata) : null;

  // The artifact route answers with bytes, so it goes straight to the
  // progress-reporting reader rather than through the JSON path below.
  if (endpoint.media === "fetch") {
    try {
      await media.renderDirectFetch({ values, started });
    } catch (error) {
      pane.write("warn", `${endpoint.method} ${path} failed`, String(error));
    } finally {
      button.disabled = false;
    }
    return;
  }

  try {
    const response = await http.send(endpoint, { path, body });
    const headers = http.responseHeaders(response);
    const streaming = (response.headers.get("content-type") || "").includes("text/event-stream");

    if (streaming && response.ok) {
      const done = await renderStream(endpoint, response, started);
      const ms = Math.round(performance.now() - started);
      http.record(endpoint, { path, status: response.status, body: done, ms, tags: sentTags, stream: true });
      if (endpoint.conversation && done && !done.error) rememberTurn(values, done);
      return;
    }

    if (endpoint.media && response.ok) {
      const payload = await response.json();
      const ms = Math.round(performance.now() - started);
      http.record(endpoint, { path, status: response.status, body: payload, ms, tags: sentTags });
      pane.chips(payload, headers);
      if (endpoint.media === "image") await media.renderImages(payload, { started });
      else if (endpoint.media === "video") await media.followVideo(payload, { endpoint, started });
      else if (endpoint.media === "speech") await media.renderSpeech(payload, { started });
      return;
    }

    const text = await response.text();
    const ms = Math.round(performance.now() - started);
    const parsed = parseJson(text);
    if (!endpoint.anonymous) {
      http.record(endpoint, { path, status: response.status, body: parsed, ms, tags: sentTags });
    }
    pane.write(
      pane.cssClass(response.status),
      `${endpoint.method} ${path} → HTTP ${response.status} (${ms} ms)`,
      pretty(text) + pane.explain(response.status, text),
    );
    pane.chips(parsed, headers);
    if (endpoint.conversation && response.ok) rememberTurn(values, parsed);
    if (endpoint.after && response.ok) endpoint.after(parsed, { values });
  } catch (error) {
    // Gateway 1.45.1 admits GET and POST across origins, not PUT or DELETE,
    // so a browser's preflight for those fails before the request is sent.
    // These are issuer and operator routes, which a backend calls; the
    // command below is that call.
    const blocked = endpoint.method === "PUT" || endpoint.method === "DELETE";
    pane.write(
      "err",
      `${endpoint.method} ${path} → ${blocked ? "refused by the browser (CORS)" : "network error"}`,
      blocked
        ? `${error}\n\nThe gateway's CORS policy allows GET and POST from a page, not ${endpoint.method}, ` +
            `so the browser refused to send this. It is an issuer route, which an application's ` +
            `backend calls. The same request from a shell:\n\n${http.curlFor(endpoint, path, body)}`
        : `${error}\n\nIs the service running, and does its HTTP_CORS_ORIGINS admit ${location.origin}?`,
    );
  } finally {
    button.disabled = false;
  }
}

// Base64 bodies are huge and unreadable; show their size instead.
function redact(body) {
  return JSON.parse(
    JSON.stringify(body, (key, value) =>
      (key === "data" || key === "audio_base64") && typeof value === "string" && value.length > 200
        ? `<${Math.round((value.length * 3) / 4 / 1024)} kB base64>`
        : value,
    ),
  );
}

// --- Streams -----------------------------------------------------------------
//
// Completions send `chunk` events with text and finish with `done`, which
// names the model that answered and its cost. A streamed conversation turn
// sends `chunk` events (text, or thinking with include_thinking) and finishes
// with `done` carrying the whole turn a buffered call would return. Either can
// end with an `error` event instead: the 200 status line was already sent when
// the stream broke, so the failure arrives in-band and is still a failure.

async function renderStream(endpoint, response, started) {
  let text = "";
  let thinking = "";
  let chunks = 0;
  let keepalives = 0;
  let done = null;

  pane.status("ok", "stream open…");
  pane.out("");

  const show = () => {
    pane.out((thinking ? `[thinking]\n${thinking}\n\n[answer]\n` : "") + text);
  };

  for await (const { event, data } of http.events(response)) {
    const ms = Math.round(performance.now() - started);
    if (event === "comment") {
      keepalives += 1;
      pane.status("ok", `waiting… ${keepalives} keepalive(s), ${ms} ms — this engine sends the turn in one piece`);
    } else if (event === "chunk") {
      chunks += 1;
      if (data.thinking) thinking += data.thinking;
      if (data.text) text += data.text;
      pane.status("ok", `streaming… ${chunks} chunks, ${ms} ms`);
      show();
    } else if (event === "done") {
      done = data;
      pane.status("ok", `stream complete → ${data.chunks ?? chunks} chunks, ${ms} ms`);
      pane.chips(data);
      if (endpoint.conversation) {
        pane.out(
          (data.thinking_text ? `[thinking]\n${data.thinking_text}\n\n[answer]\n` : "") +
            (data.text || text) +
            `\n\n--- done event ---\n${pretty(data)}`,
        );
      }
    } else if (event === "error") {
      done = data;
      pane.status("err", `stream failed after ${data.chunks_delivered ?? chunks} chunks`);
      pane.out(`${text}\n\n--- ${data.error} ---\n${data.detail || ""}`);
    }
  }
  return done;
}

// --- Conversation ------------------------------------------------------------

function rememberTurn(values, turn) {
  if (values.message) history.push({ role: "user", content: values.message });
  if (turn.conversation_token) {
    // Stored as the assistant turn's content, in the position it happened.
    // The token is opaque; this page never looks inside it.
    history.push({ role: "assistant", content: turn.conversation_token });
  }
  renderForm();
  // Clear only the message, so the next turn starts on an empty box while
  // the engine, model, and system prompt stay as chosen.
  form.setValue("message", "");
  document.getElementById("f_message")?.focus();
}

// --- Boot --------------------------------------------------------------------

connection.startConnection();
context.render();
renderNav();
renderForm({ fresh: true });
history_replace(active.id);
