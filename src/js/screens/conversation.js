// POST /v1/conversations/turn as a conversation, with a tool loop.
//
// The service is stateless, so the whole history travels on every turn and
// lives here. Each turn's conversation_token goes back as the content of an
// assistant message in the position that turn happened; the page never looks
// inside it. A turn that wants a tool ends with finish_reason "tool_use" and
// its calls; the caller runs them and answers each with a neutral
// tool_result message, which the gateway turns into the serving engine's own
// shape:
//
//   {"type": "tool_result", "tool_call_id": "toolu_01A", "result": {...}, "is_error": false}
//
// The page's own tools (js/tools.js) answer automatically, so the loop can be
// watched end to end. Tools you paste into the tools field are yours: their
// calls stop the loop and wait for the results you type.
//
// The presets mirror the sample console's conversation screen: a tool-use
// demo, and a fail-fast turn that sets a short request_timeout_seconds with
// retry_policy "none", so one call gets one attempt and a timeout surfaces as
// a 504 rather than as two silent SDK retries.

import { h, pretty, parseJson, usd } from "../dom.js";
import * as form from "../form.js";
import * as http from "../http.js";
import * as pane from "../response.js";
import * as stream from "../stream.js";
import * as tools from "../tools.js";
import { shared, compact } from "../fields.js";

const PREFIX = "cv";
const PATH = "/v1/conversations/turn";
const MAX_STEPS = 6;
const DEMO_QUESTION = "What's the status of ticket TCK-1042, and what time is it for me right now?";
const DEMO_SYSTEM = "You are a support assistant. Use the tools to look things up; answer in two short sentences.";

// Kept for the page's life, so switching tabs does not lose the conversation.
let messages = []; // what the gateway receives
let transcript = []; // what the page draws
let pending = null; // tool calls waiting for results the user types

const FIELDS = [
  shared.engine(),
  shared.model(),
  { name: "system_prompt", type: "text", value: "You are terse." },
  { name: "message", type: "textarea", value: "My favorite color is teal. Reply OK." },
  {
    name: "attach",
    label: "attach files",
    type: "file",
    multiple: true,
    accept: "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/*,.md,.json,.xml,.csv",
    optional: true,
    hint: "sent as media parts in this message; every later turn sends them again and is billed for them",
  },
  { name: "stream", type: "checkbox", value: false, hint: "chunks as they arrive, then the whole turn" },
  { name: "page_tools", label: "offer the page's tools", type: "checkbox", value: false, hint: "lookup_ticket and get_current_time, answered by this page" },
  shared.maxTokens("512"),
  shared.temperature(),
  shared.thinking(),
  { name: "include_thinking", type: "checkbox", value: false, more: true, hint: "return the model's reasoning as thinking_text" },
  shared.timeout(),
  shared.retry(),
  shared.fallback(),
  shared.cache(),
  { name: "tool_choice", type: "text", value: "", optional: true, more: true, hint: "a tool name forces that tool; refused on models that take no forced choice" },
  { name: "tools", label: "your own tools", type: "json", value: "", optional: true, more: true, rows: 6, hint: "a list of {name, description, input_schema}; their calls wait for results you type" },
];

// --- Drawing -----------------------------------------------------------------

function meta(turn) {
  const bits = [[turn.engine, turn.model].filter(Boolean).join(" · ")];
  if (turn.served_by_fallback) bits.push("fallback");
  if (turn.cache_hit) bits.push("cache hit");
  if (turn.usd_cost !== undefined && turn.usd_cost !== null) bits.push(usd(turn.usd_cost));
  if (turn.finish_reason && turn.finish_reason !== "complete") bits.push(turn.finish_reason);
  if (turn.run_grant) bits.push(`run ${usd(turn.run_grant.spent_usd)} of ${usd(turn.run_grant.spend_limit_usd)}`);
  return bits.filter(Boolean).join(" · ");
}

function bubble(entry) {
  if (entry.role === "user") {
    return h("div", { class: "msg user" },
      h("div", { class: "who", text: "you" }),
      h("div", { class: "body", text: entry.text }),
      entry.files && entry.files.length ? h("div", { class: "meta", text: `attached: ${entry.files.join(", ")}` }) : null);
  }
  if (entry.role === "assistant") {
    return h("div", { class: "msg assistant" },
      h("div", { class: "who", text: "assistant" }),
      entry.thinking ? h("details", { class: "thinking" }, h("summary", { text: "thinking" }), h("div", { text: entry.thinking })) : null,
      h("div", { class: "body", text: entry.text || (entry.live ? "…" : "(no text)") }),
      entry.meta ? h("div", { class: "meta", text: entry.meta }) : null);
  }
  if (entry.role === "tool_call") {
    return h("div", { class: "msg tool" },
      h("div", { class: "who", text: `tool call · ${entry.name}` }),
      h("code", { class: "body", text: JSON.stringify(entry.input) }));
  }
  if (entry.role === "tool_result") {
    return h("div", { class: `msg tool ${entry.is_error ? "tool-error" : ""}` },
      h("div", { class: "who", text: `${entry.by} · ${entry.name}${entry.is_error ? " · is_error" : ""}` }),
      h("code", { class: "body", text: JSON.stringify(entry.result) }));
  }
  return h("div", { class: "msg note-msg", text: entry.text });
}

// --- The screen --------------------------------------------------------------

export function conversation(container, { endpoint }) {
  const chat = h("div", { class: "chat", "aria-live": "polite" });
  const fieldsBox = h("div");
  const pendingBox = h("div");
  const actions = h("div", { class: "actions" });
  let busy = false;

  function drawChat() {
    chat.replaceChildren(
      ...(transcript.length
        ? transcript.map(bubble)
        : [h("p", { class: "note", text: "No turns yet. Send one, or run the tool-use demo." })]),
    );
    chat.scrollTop = chat.scrollHeight;
  }

  function drawPending() {
    pendingBox.replaceChildren();
    if (!pending) return;
    const boxes = pending.calls.map((call) => {
      const area = h("textarea", { rows: 2, spellcheck: "false" });
      area.value = JSON.stringify({ output: `result for ${call.name}` });
      return { call, area };
    });
    pendingBox.append(
      h("h3", { text: "Your tools were called. Type each result as a JSON object, then send them back." }),
      ...boxes.map(({ call, area }) =>
        h("label", {}, h("span", { class: "field-label", text: `${call.name}(${JSON.stringify(call.input)})` }), area)),
      h("button", {
        type: "button",
        text: "Send these results",
        onclick: () => {
          for (const { call, area } of boxes) {
            const result = parseJson(area.value);
            const value = result && typeof result === "object" ? result : { output: area.value };
            messages.push({ type: "tool_result", tool_call_id: call.id, result: value, is_error: false });
            transcript.push({ role: "tool_result", by: "you", name: call.name, result: value, is_error: false });
          }
          pending = null;
          drawPending();
          drawChat();
          converse({ question: null });
        },
      }),
    );
  }

  function drawActions() {
    const button = (text, onclick, cls) => h("button", { type: "button", text, onclick, class: cls, disabled: busy || undefined });
    actions.replaceChildren(
      button("Send turn", () => converse({ question: readMessage() })),
      button("Tool-use demo", demo, "secondary"),
      button("Fail-fast turn", failFast, "secondary"),
      button(`Reset history (${messages.length} messages)`, () => {
        messages = [];
        transcript = [];
        pending = null;
        drawAll();
        pane.write("muted", "Conversation history cleared.", "");
      }, "secondary"),
    );
  }

  function drawAll() {
    drawChat();
    drawPending();
    drawActions();
  }

  function readMessage() {
    const values = form.readFields(FIELDS, { prefix: PREFIX });
    return values.message ? { text: values.message, files: values.attach || [] } : null;
  }

  function body(overrides = {}) {
    const values = form.readFields(FIELDS, { prefix: PREFIX });
    const out = compact(values, ["message", "attach", "page_tools", "tools"]);
    if (out.prompt_cache) out.prompt_cache = { retention: out.prompt_cache };
    const own = values.tools ? JSON.parse(values.tools) : null;
    const offered = [...(own || []), ...(values.page_tools || overrides.page_tools ? tools.TOOLS : [])];
    if (offered.length) out.tools = offered;
    delete overrides.page_tools;
    return http.withTags(endpoint, { ...out, ...overrides, messages: [...messages] });
  }

  function userMessage({ text, files }) {
    if (!files || !files.length) return { role: "user", content: text };
    return {
      role: "user",
      content: [
        { type: "text", text },
        ...files.map((f) => ({ type: "media", mime_type: f.mime_type, data: f.data, filename: f.filename })),
      ],
    };
  }

  // One request. Returns the turn, or null after drawing the failure.
  async function sendTurn(payload, label) {
    const started = performance.now();
    pane.reset();
    pane.write("muted", `POST ${PATH} … ${label}`, `request body:\n${pretty(http.redact(payload))}`);
    const live = { role: "assistant", text: "", live: true };
    let response;
    try {
      response = await http.send(endpoint, { path: PATH, body: payload });
    } catch (error) {
      pane.write("err", `POST ${PATH} → network error`, String(error));
      return null;
    }
    const headers = http.responseHeaders(response);
    const tags = payload.tags || null;
    const isStream = (response.headers.get("content-type") || "").includes("text/event-stream");

    if (isStream && response.ok) {
      transcript.push(live);
      drawChat();
      const done = await stream.render(response, started, {
        turn: true,
        onText: (text, thinking) => {
          live.text = text;
          live.thinking = thinking;
          drawChat();
        },
      });
      transcript.pop();
      http.record(endpoint, { path: PATH, status: response.status, body: done, ms: Math.round(performance.now() - started), tags, stream: true });
      if (!done || done.error) {
        transcript.push({ role: "error", text: `stream failed: ${done ? done.error : "no done event"}` });
        return null;
      }
      return done;
    }

    const text = await response.text();
    const parsed = parseJson(text);
    const ms = Math.round(performance.now() - started);
    http.record(endpoint, { path: PATH, status: response.status, body: parsed, ms, tags });
    pane.write(
      pane.cssClass(response.status),
      `POST ${PATH} → HTTP ${response.status} (${ms} ms)`,
      pretty(text) + pane.explain(response.status, text),
    );
    pane.chips(parsed, headers);
    if (!response.ok) {
      transcript.push({ role: "error", text: `HTTP ${response.status}: ${(parsed && (parsed.detail || parsed.error)) || text}` });
      return null;
    }
    return parsed;
  }

  // Send turns until the model stops asking for the page's tools, up to a
  // limit so a model that loops cannot spend without end.
  async function converse({ question, overrides = {}, label = "" }) {
    if (busy) return;
    busy = true;
    drawActions();
    try {
      let first = true;
      for (let step = 1; step <= MAX_STEPS; step += 1) {
        const payload = body({ ...overrides });
        if (first && question) payload.messages.push(userMessage(question));
        const turn = await sendTurn(payload, label || (step > 1 ? `(tool loop, step ${step})` : ""));
        if (!turn) break;

        // Only a turn that succeeded joins the history, so a failed one can
        // be sent again without leaving a dangling question behind it.
        if (first && question) {
          messages.push(payload.messages[payload.messages.length - 1]);
          transcript.push({ role: "user", text: question.text, files: question.files.map((f) => f.filename) });
          form.setValue("message", "", { prefix: PREFIX });
        }
        first = false;
        if (turn.conversation_token) messages.push({ role: "assistant", content: turn.conversation_token });
        const calls = turn.finish_reason === "tool_use" ? turn.tool_calls || [] : [];
        const asks = calls.length ? `(asks for ${calls.length} tool${calls.length === 1 ? "" : "s"})` : "";
        transcript.push({ role: "assistant", text: turn.text || asks, thinking: turn.thinking_text, meta: meta(turn) });

        if (!calls.length) break;
        for (const call of calls) transcript.push({ role: "tool_call", name: call.name, input: call.input });

        const mine = calls.filter((c) => tools.has(c.name));
        const yours = calls.filter((c) => !tools.has(c.name));
        for (const call of mine) {
          const { result, is_error } = tools.run(call.name, call.input);
          messages.push({ type: "tool_result", tool_call_id: call.id, result, is_error });
          transcript.push({ role: "tool_result", by: "page", name: call.name, result, is_error });
        }
        drawChat();
        if (yours.length) {
          pending = { calls: yours };
          break;
        }
        if (step === MAX_STEPS) transcript.push({ role: "note", text: `Stopped after ${MAX_STEPS} turns in one loop.` });
      }
    } catch (error) {
      pane.write("err", "Request not sent", String(error));
    } finally {
      busy = false;
      drawAll();
    }
  }

  function demo() {
    form.setValue("message", DEMO_QUESTION, { prefix: PREFIX });
    converse({
      question: { text: DEMO_QUESTION, files: [] },
      overrides: { page_tools: true, system_prompt: DEMO_SYSTEM },
      label: "(tool-use demo)",
    });
  }

  function failFast() {
    const values = form.readFields(FIELDS, { prefix: PREFIX });
    const text = values.message || "Write a 300-word story about a lighthouse keeper.";
    converse({
      question: { text, files: values.attach || [] },
      overrides: {
        request_timeout_seconds: values.request_timeout_seconds || 0.5,
        retry_policy: "none",
        stream: false,
      },
      label: "(fail-fast: one attempt, short deadline)",
    });
  }

  form.renderFields(fieldsBox, FIELDS, { prefix: PREFIX });
  container.append(
    chat,
    pendingBox,
    fieldsBox,
    h("p", {
      class: "note",
      text:
        "History lives in this page because the service is stateless. Send once, then ask " +
        "'What is my favorite color?' to watch the token carry context. The tool-use demo " +
        "offers lookup_ticket and get_current_time and answers their calls from this page. " +
        "Fail-fast sends one attempt with a 0.5 s deadline (or yours): a slow answer comes " +
        "back as 504 provider_timeout instead of being retried. Once the history holds a " +
        "provider's tool call, only that provider's models can read it.",
    }),
    actions,
  );
  drawAll();
}
