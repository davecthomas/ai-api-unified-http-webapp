// The OpenAI-compatible routes: OpenAI's own request and response shapes, run
// through the same library calls as the native routes (profiles, fallbacks,
// routing, guardrails, cost events). An OpenAI SDK reaches them by changing
// one setting, base_url, which is what the snippet under each answer shows.
//
// Streams come in OpenAI's two formats: chat completion chunks ending with
// `data: [DONE]`, and the Responses API's named events ending with
// `response.completed`. Both carry the gateway's `ai_api_unified` outcome
// (engine, model, usd_cost) on the last frame, and both send `: keepalive`
// comments while an engine that does not stream natively works.

import { h, pretty, table } from "../dom.js";
import * as connection from "../connection.js";
import * as http from "../http.js";
import * as pane from "../response.js";

const OPENAI_BASE = "/openai/v1";

// --- Model ids ------------------------------------------------------------------

let modelIds = null;
let modelBase = null;

export function modelSuggestions(kind = "chat") {
  if (!modelIds || modelBase !== connection.base()) {
    modelBase = connection.base();
    modelIds = http.send({ id: "openai-models", profile: true }, { method: "GET", path: `${OPENAI_BASE}/models` })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((d) => d.data.map((m) => m.id))
      .catch(() => []);
  }
  return modelIds.then((ids) => ids
    .filter((id) => (kind === "embeddings" ? /embed|^google-gemini$|^openai$|^bedrock$/.test(id) : !/embed/.test(id)))
    .map((id) => ({ value: id })));
}

// --- Building requests ----------------------------------------------------------

function userContent(text, files) {
  if (!files || !files.length) return text;
  const parts = [{ type: "text", text }];
  for (const f of files) {
    const url = `data:${f.mime_type};base64,${f.data}`;
    if (f.mime_type.startsWith("image/")) parts.push({ type: "image_url", image_url: { url } });
    else parts.push({ type: "file", file: { file_data: url, filename: f.filename || "attachment" } });
  }
  return parts;
}

// tool_choice as a word (auto, none, required) or a function's name, in each
// route's own shape for a named function.
function toolChoice(value, kind) {
  if (!value) return undefined;
  if (["auto", "none", "required"].includes(value)) return value;
  return kind === "chat" ? { type: "function", function: { name: value } } : { type: "function", name: value };
}

const given = (x) => x !== null && x !== undefined && x !== "";

export function buildChat(values, body) {
  const messages = [];
  if (values.system) messages.push({ role: "system", content: values.system });
  messages.push({ role: "user", content: userContent(values.message, values.attach) });
  const out = { model: values.model, messages };
  if (values.stream) {
    out.stream = true;
    if (values.include_usage) out.stream_options = { include_usage: true };
  }
  if (values.max_completion_tokens) out.max_completion_tokens = values.max_completion_tokens;
  if (given(values.temperature)) out.temperature = values.temperature;
  if (given(values.top_p)) out.top_p = values.top_p;
  if (values.stop) out.stop = values.stop;
  if (given(values.seed)) out.seed = values.seed;
  if (values.reasoning_effort) out.reasoning_effort = values.reasoning_effort;
  if (values.include_reasoning) out.include_reasoning = true;
  if (body.response_format) out.response_format = body.response_format;
  if (body.tools) out.tools = body.tools;
  if (values.tool_choice) out.tool_choice = toolChoice(values.tool_choice, "chat");
  if (values.user) out.user = values.user;
  return out;
}

export function buildResponses(values, body) {
  const out = { model: values.model, input: values.input };
  if (values.instructions) out.instructions = values.instructions;
  if (values.stream) out.stream = true;
  if (values.max_output_tokens) out.max_output_tokens = values.max_output_tokens;
  if (given(values.temperature)) out.temperature = values.temperature;
  if (given(values.top_p)) out.top_p = values.top_p;
  if (values.reasoning_effort || values.reasoning_summary) {
    out.reasoning = {};
    if (values.reasoning_effort) out.reasoning.effort = values.reasoning_effort;
    if (values.reasoning_summary) out.reasoning.summary = "auto";
  }
  if (body.text_format) out.text = { format: body.text_format };
  if (body.tools) out.tools = body.tools;
  if (values.tool_choice) out.tool_choice = toolChoice(values.tool_choice, "responses");
  if (values.safety_identifier) out.safety_identifier = values.safety_identifier;
  return out;
}

export function buildEmbeddings(values) {
  const inputs = values.input || [];
  return {
    model: values.model,
    input: inputs.length === 1 ? inputs[0] : inputs,
    encoding_format: values.encoding_format || "float",
  };
}

// --- The SDK snippet ------------------------------------------------------------

function py(value, indent = 4) {
  // JSON is nearly Python; booleans and null are not.
  return JSON.stringify(value, null, indent)
    .replace(/\btrue\b/g, "True")
    .replace(/\bfalse\b/g, "False")
    .replace(/\bnull\b/g, "None");
}

export function snippet(kind, body) {
  if (!body) return null;
  const args = Object.entries(body)
    .filter(([k]) => !["metadata", "include_reasoning"].includes(k))
    .map(([k, v]) => `    ${k}=${py(v).replace(/\n/g, "\n    ")},`);
  const extra = body.include_reasoning ? ['    extra_body={"include_reasoning": True},'] : [];
  if (body.metadata) args.push(`    metadata=${py(body.metadata).replace(/\n/g, "\n    ")},`);
  const call = { chat: "client.chat.completions.create", responses: "client.responses.create", embeddings: "client.embeddings.create" }[kind];
  const read = {
    chat: body.stream
      ? "for chunk in response:\n    if chunk.choices and chunk.choices[0].delta.content:\n        print(chunk.choices[0].delta.content, end=\"\")"
      : "print(response.choices[0].message.content)\nprint(response.model_extra[\"ai_api_unified\"])  # engine, model, usd_cost",
    responses: body.stream
      ? "for event in response:\n    if event.type == \"response.output_text.delta\":\n        print(event.delta, end=\"\")"
      : "print(response.output_text)\nprint(response.model_extra[\"ai_api_unified\"])",
    embeddings: "print(len(response.data), len(response.data[0].embedding))",
  }[kind];
  const headers = [];
  const attribution = http.headersFor({ profile: true });
  for (const name of ["X-Caller-Id", "X-Project-Id", "X-Team-Id", "X-Session-Id", "X-Workflow-Id", "X-Model-Profile"]) {
    if (attribution[name]) headers.push(`"${name}": "${attribution[name]}"`);
  }
  const code = [
    "from openai import OpenAI",
    "",
    "client = OpenAI(",
    `    base_url="${connection.base()}${OPENAI_BASE}",`,
    '    api_key=os.environ["KEY"],',
    headers.length ? `    default_headers={${headers.join(", ")}},` : null,
    ")",
    `response = ${call}(`,
    ...args,
    ...extra,
    ")",
    read,
  ].filter((line) => line !== null).join("\n");
  return h("details", { class: "more sdk" },
    h("summary", { text: "The same call from the OpenAI Python SDK" }),
    h("pre", { class: "cmd", text: `import os\n${code}` }));
}

// --- After a buffered answer ------------------------------------------------------

export function afterChat(body, { request }) {
  if (!body || !body.choices) return;
  const message = body.choices[0] && body.choices[0].message;
  pane.extra(
    message && message.reasoning_content ? h("details", { class: "more" }, h("summary", { text: "reasoning_content" }), h("pre", { text: message.reasoning_content })) : null,
    message && message.content ? h("p", { class: "answer", text: message.content }) : null,
    message && message.tool_calls ? h("pre", { text: `tool_calls:\n${pretty(message.tool_calls)}` }) : null,
    snippet("chat", request),
  );
}

export function afterResponses(body, { request }) {
  if (!body || !body.output) return;
  const text = body.output
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content || [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text)
    .join("");
  const reasoning = body.output.filter((item) => item.type === "reasoning");
  const calls = body.output.filter((item) => item.type === "function_call");
  pane.extra(
    h("p", { class: "note", text: `output items: ${body.output.map((i) => i.type).join(", ") || "none"}` }),
    reasoning.length ? h("details", { class: "more" }, h("summary", { text: "reasoning item" }), h("pre", { text: pretty(reasoning) })) : null,
    text ? h("p", { class: "answer", text }) : null,
    calls.length ? h("pre", { text: `function_call items:\n${pretty(calls)}` }) : null,
    snippet("responses", request),
  );
}

export function afterEmbeddings(body, { request }) {
  if (!body || !body.data) return;
  const first = body.data[0];
  const dims = first ? (typeof first.embedding === "string" ? Math.round((first.embedding.length * 3) / 4 / 4) : first.embedding.length) : 0;
  pane.extra(
    h("p", { text: `${body.data.length} vector(s) of ${dims} dimensions from ${body.model}${first && typeof first.embedding === "string" ? " (base64 float32)" : ""}.` }),
    table([
      { label: "index", value: (d) => d.index, class: "num" },
      { label: "first values", value: (d) => (typeof d.embedding === "string" ? `${d.embedding.slice(0, 40)}…` : d.embedding.slice(0, 5).map((x) => x.toFixed(4)).join(", ") + ", …") },
    ], body.data),
    snippet("embeddings", request),
  );
}

export function afterModels(body) {
  if (!body || !body.data) return;
  // Every id is owned by the gateway, so group by the engine the id names.
  const byEngine = new Map();
  for (const m of body.data) {
    const engine = m.id.split(":")[0];
    if (!byEngine.has(engine)) byEngine.set(engine, []);
    if (m.id.includes(":")) byEngine.get(engine).push(m.id.slice(engine.length + 1));
  }
  pane.extra(
    h("p", { text: `${body.data.length} model ids across ${byEngine.size} engines. Chat and embeddings accept any of them as model; a bare engine means its default model.` }),
    table([
      { label: "engine", value: (r) => r[0] },
      { label: "models", value: (r) => r[1].length, class: "num" },
      { label: "", value: (r) => r[1].slice(0, 6).join(", ") + (r[1].length > 6 ? ", …" : "") },
    ], [...byEngine.entries()]),
  );
}

// --- Streams --------------------------------------------------------------------

export async function renderStream(response, started, { kind, request }) {
  let text = "";
  let reasoning = "";
  let frames = 0;
  let keepalives = 0;
  let final = null; // the frame or response carrying ai_api_unified
  let failure = null;
  const types = new Map();
  const toolCalls = [];

  pane.status("ok", "stream open…");
  pane.out("");
  const show = () => pane.out((reasoning ? `[reasoning]\n${reasoning}\n\n[answer]\n` : "") + text);

  for await (const { event, data } of http.events(response)) {
    const ms = Math.round(performance.now() - started);
    if (event === "comment") {
      keepalives += 1;
      pane.status("ok", `waiting… ${keepalives} keepalive(s), ${ms} ms — this engine sends the turn in one piece`);
      continue;
    }
    frames += 1;
    if (kind === "chat") {
      if (data === "[DONE]") {
        types.set("[DONE]", 1);
        break;
      }
      if (data && data.error) {
        failure = data;
        break;
      }
      types.set("chat.completion.chunk", (types.get("chat.completion.chunk") || 0) + 1);
      const choice = data && data.choices && data.choices[0];
      if (choice && choice.delta) {
        if (choice.delta.content) text += choice.delta.content;
        if (choice.delta.reasoning_content) reasoning += choice.delta.reasoning_content;
        if (choice.delta.tool_calls) toolCalls.push(...choice.delta.tool_calls);
      }
      if (data && data.ai_api_unified) final = data;
    } else {
      const type = (data && data.type) || event;
      types.set(type, (types.get(type) || 0) + 1);
      if (type === "response.output_text.delta") text += data.delta;
      else if (type === "response.reasoning_summary_text.delta" || type === "response.reasoning_text.delta") reasoning += data.delta;
      else if (type === "response.output_item.done" && data.item && data.item.type === "function_call") toolCalls.push(data.item);
      else if (type === "response.completed") final = data.response;
      else if (type === "response.failed" || type === "error") failure = data;
    }
    pane.status("ok", `streaming… ${frames} frames, ${ms} ms`);
    show();
  }

  const ms = Math.round(performance.now() - started);
  if (failure) {
    pane.status("err", `stream failed after ${frames} frames`);
    pane.out(`${text}\n\n--- error ---\n${pretty(failure)}`);
  } else {
    pane.status("ok", `stream complete → ${frames} frames, ${keepalives} keepalive(s), ${ms} ms`);
    pane.chips(final || {});
    if (toolCalls.length) pane.out(`${text}\n\n--- tool calls ---\n${pretty(toolCalls)}`);
  }
  pane.extra(
    h("p", { class: "note", text: `Frames: ${[...types.entries()].map(([t, n]) => `${t} ×${n}`).join(", ")}${final ? ". The outcome object rode on the last frame." : ""}` }),
    final && final.ai_api_unified ? h("pre", { text: `ai_api_unified: ${pretty(final.ai_api_unified)}` }) : null,
    snippet(kind, request),
  );
  if (failure) return { error: (failure.error && (failure.error.code || failure.error.type)) || "stream_error" };
  return final ? { ...final, model: final.ai_api_unified ? final.ai_api_unified.model : final.model } : { usd_cost: null };
}

