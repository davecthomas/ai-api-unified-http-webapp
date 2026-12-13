// POST /v1/conversations/turn as a conversation, with a tool loop.
//
// The service is stateless, so the whole history travels on every turn and
// lives here. Each turn's conversation_token goes back as the content of an
// assistant message in the position that turn happened; the page never looks
// inside it. A turn that wants a tool ends with finish_reason "tool_use" and
// its calls. Then the caller runs them and answers each with a neutral
// tool_result message, which the gateway turns into the serving engine's own
// format:
//
//   {"type": "tool_result", "tool_call_id": "toolu_01A", "result": {...}, "is_error": false}
//
// The page's own tools (lib/tools.ts) answer automatically, so the loop can
// be watched end to end. Tools pasted into the tools field are yours: their
// calls stop the loop and wait for the results you type.
//
// The state is a module store rather than component state, so switching tabs
// mid-turn neither loses the conversation nor orphans a running loop.

import { create } from "zustand";
import type { Body, EndpointSpec, FileData } from "@/endpoints/types";
import { compact, promptCache } from "@/endpoints/fields";
import { chipsFor, type Chip } from "@/lib/chips";
import { curlFor, record, redact, responseHeaders, send, withTags } from "@/lib/http";
import { explain } from "@/lib/explain";
import { errorDetail, failureLine } from "@/lib/errors";
import { parseJson, pretty } from "@/lib/format";
import { renderStream } from "@/lib/stream";
import * as tools from "@/lib/tools";
import { readValues, useForms } from "@/stores/forms";
import { checkBuiltinTools, withBuiltinTools } from "@/components/builtin/form";
import { resultsOf } from "@/lib/builtin-tools";
import { pane, toneFor } from "@/stores/response";

export const PATH = "/v1/conversations/turn";
const MAX_STEPS = 6;
export const DEMO_QUESTION = "What's the status of ticket TCK-1042, and what time is it for me right now?";
const DEMO_SYSTEM = "You are a support assistant. Use the tools to look things up; answer in two short sentences.";
const FAIL_FAST_TEXT = "Write a 300-word story about a lighthouse keeper.";

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  /** A built-in kind the caller runs (shell, text_editor, memory, apply_patch), or mcp for an approval. */
  builtin_tool?: string | null;
}

type EntryBody =
  | { kind: "user"; text: string; files: string[] }
  | {
      kind: "assistant";
      text: string;
      thinking?: string;
      chips: Chip[];
      live?: boolean;
      tools?: Body;
      /** The stream failed after this text arrived. Shown, but never sent back as history. */
      cutOff?: boolean;
    }
  | { kind: "tool_call"; name: string; input: unknown; builtin?: string }
  | { kind: "tool_result"; by: "page" | "you"; name: string; result: unknown; is_error: boolean }
  | { kind: "error"; text: string; tools?: Body }
  | { kind: "note"; text: string };

export type Entry = EntryBody & { id: number };

interface Question {
  text: string;
  files: FileData[];
}

interface SessionState {
  /** What the gateway receives. */
  messages: Body[];
  /** What the page draws. */
  transcript: Entry[];
  /** Calls to your own tools, waiting for the results you type. */
  pending: ToolCall[] | null;
  /** The last turn's built-in tool run was paused by the provider; sending the history again resumes it. */
  paused: boolean;
  busy: boolean;
}

export const useSession = create<SessionState>(() => ({ messages: [], transcript: [], pending: null, paused: false, busy: false }));

const set = useSession.setState;
const get = useSession.getState;
let seq = 0;

function push(entry: EntryBody): number {
  seq += 1;
  const id = seq;
  set((s) => ({ transcript: [...s.transcript, { ...entry, id } as Entry] }));
  return id;
}

function patch(id: number, update: Partial<Extract<EntryBody, { kind: "assistant" }>>) {
  set((s) => ({ transcript: s.transcript.map((e) => (e.id === id && e.kind === "assistant" ? { ...e, ...update } : e)) }));
}

function drop(id: number) {
  set((s) => ({ transcript: s.transcript.filter((e) => e.id !== id) }));
}

function userMessage({ text, files }: Question): Body {
  if (!files.length) return { role: "user", content: text };
  return {
    role: "user",
    content: [{ type: "text", text }, ...files.map((f) => ({ type: "media", mime_type: f.mime_type, data: f.data, filename: f.filename }))],
  };
}

/**
 * The library's default system prompt. A turn must carry one, and Bedrock
 * refuses an empty one, so a blank field sends this.
 */
export const DEFAULT_SYSTEM = "You are a helpful assistant.";

/** A turn's body from the form: blank system prompt filled, built-in tools and own tools attached. */
export function buildPayload(spec: EndpointSpec, overrides: Body & { page_tools?: boolean }): Body {
  const values = readValues(spec);
  const out = promptCache(withBuiltinTools(values, compact(values, ["message", "attach", "page_tools", "tools", "builtin_tools"])));
  out.system_prompt ??= DEFAULT_SYSTEM;
  const own = values.tools ? (JSON.parse(String(values.tools)) as tools.ToolSpec[]) : null;
  const { page_tools: forcePageTools, ...rest } = overrides;
  const offered = [...(own || []), ...(values.page_tools || forcePageTools ? tools.TOOLS : [])];
  if (offered.length) out.tools = offered;
  return withTags(spec, { ...out, ...rest, messages: [...get().messages] });
}

// One request. Returns the turn, or null after drawing the failure.
async function sendTurn(spec: EndpointSpec, payload: Body, label: string): Promise<Body | null> {
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  pane.reset();
  pane.request({ method: "POST", path: PATH, body: redact(payload), curl: curlFor(spec, PATH, payload, "POST") });
  pane.write("pending", `POST ${PATH} … ${label}`.trim(), "");
  const tags = (payload.tags as Record<string, string> | undefined) || null;

  let response: Response;
  try {
    response = await send(spec, { method: "POST", path: PATH, body: payload });
  } catch (error) {
    pane.fail(`POST ${PATH}`, error);
    push({ kind: "error", text: failureLine(error) });
    return null;
  }
  const headers = responseHeaders(response);
  const streaming = (response.headers.get("content-type") || "").includes("text/event-stream");

  if (streaming && response.ok) {
    const live = push({ kind: "assistant", text: "", chips: [], live: true });
    let arrived = "";
    const done = await renderStream(response, started, {
      turn: true,
      onText: (text, thinking) => {
        arrived = text || thinking || arrived;
        patch(live, { text, thinking });
      },
    });
    // A stream can fail after text arrived: keep that text in view, marked cut off.
    if ((!done || done.error) && arrived) patch(live, { live: false, cutOff: true });
    else drop(live);
    record(spec, { path: PATH, status: response.status, body: done, ms: elapsed(), tags, stream: true });
    if (!done || done.error) {
      // A refusal or a pause after text still says what the tools found.
      push({
        kind: "error",
        text: `stream failed: ${done ? `${String(done.error)}${done.detail ? `: ${String(done.detail)}` : ""}` : "no done event"}`,
        tools: resultsOf(done) ? (done ?? undefined) : undefined,
      });
      return null;
    }
    return done;
  }

  const text = await response.text();
  const parsed = parseJson<Body>(text);
  record(spec, { path: PATH, status: response.status, body: parsed, ms: elapsed(), tags });
  pane.result(response.status, elapsed());
  pane.write(toneFor(response.status), `POST ${PATH} → HTTP ${response.status} (${elapsed()} ms)`, pretty(text));
  pane.hint(explain(response.status, text));
  pane.chips(parsed, headers);
  if (!response.ok) {
    push({
      kind: "error",
      text: `HTTP ${response.status}: ${errorDetail(parsed) || text}`,
      tools: resultsOf(parsed) ? (parsed ?? undefined) : undefined,
    });
    return null;
  }
  return parsed;
}

// Send turns until the model stops asking for the page's tools. A limit stops a
// model that loops from spending without end.
export async function converse(
  spec: EndpointSpec,
  { question, overrides = {}, label = "" }: { question: Question | null; overrides?: Body & { page_tools?: boolean }; label?: string },
): Promise<void> {
  if (get().busy) return;
  const values = readValues(spec);
  const problem = checkBuiltinTools(values, Boolean(values.page_tools || overrides.page_tools || values.tools));
  if (problem) {
    pane.reset();
    pane.write("err", "Request not sent", problem);
    push({ kind: "error", text: problem });
    return;
  }
  set({ busy: true, paused: false });
  try {
    let first = true;
    for (let step = 1; step <= MAX_STEPS; step += 1) {
      const payload = buildPayload(spec, { ...overrides });
      const asked = first && question ? userMessage(question) : null;
      if (asked) (payload.messages as Body[]).push(asked);
      const turn = await sendTurn(spec, payload, label || (step > 1 ? `(tool loop, step ${step})` : ""));
      if (!turn) break;

      // Only a turn that succeeded joins the history, so a failed one can be
      // sent again without leaving a dangling question behind it.
      if (asked && question) {
        set((s) => ({ messages: [...s.messages, asked] }));
        push({ kind: "user", text: question.text, files: question.files.map((f) => f.filename) });
        // Sent files already travel in the history; attaching them again
        // would bill them twice.
        useForms.getState().setValues(spec.id, { message: "", attach: [] });
      }
      first = false;
      if (turn.conversation_token) set((s) => ({ messages: [...s.messages, { role: "assistant", content: turn.conversation_token }] }));
      const calls = turn.finish_reason === "tool_use" ? (turn.tool_calls as ToolCall[]) || [] : [];
      const asks = calls.length ? `(asks for ${calls.length} tool${calls.length === 1 ? "" : "s"})` : "";
      push({
        kind: "assistant",
        text: String(turn.text || asks),
        thinking: (turn.thinking_text as string) || undefined,
        // The response pane's reading: engine, cost, tokens, finish, run grant.
        chips: chipsFor(turn),
        tools: resultsOf(turn) ? turn : undefined,
      });
      if (turn.finish_reason === "paused") {
        set({ paused: true });
        push({
          kind: "note",
          text: "The provider paused its tool run. Continue sends the history back, with the same tools, to resume it.",
        });
        break;
      }

      if (!calls.length) break;
      for (const call of calls) push({ kind: "tool_call", name: call.name, input: call.input, builtin: call.builtin_tool || undefined });

      // The page answers its own demo tools; built-in kinds and your tools wait for you.
      const pageRuns = (c: ToolCall) => !c.builtin_tool && tools.has(c.name);
      const yours = calls.filter((c) => !pageRuns(c));
      for (const call of calls.filter(pageRuns)) {
        const { result, is_error } = tools.run(call.name, call.input);
        set((s) => ({ messages: [...s.messages, { type: "tool_result", tool_call_id: call.id, result, is_error }] }));
        push({ kind: "tool_result", by: "page", name: call.name, result, is_error });
      }
      if (yours.length) {
        set({ pending: yours });
        break;
      }
      if (step === MAX_STEPS) push({ kind: "note", text: `Stopped after ${MAX_STEPS} turns in one loop.` });
    }
  } catch (error) {
    pane.write("err", "Request not sent", String(error));
    push({ kind: "error", text: `request not sent: ${error}` });
  } finally {
    set({ busy: false });
  }
}

/** What you answered one waiting call with: a JSON object, as the gateway requires. */
export interface Answer {
  result: Record<string, unknown>;
  is_error: boolean;
}

/** Answers the calls waiting on you (your tools, built-in kinds you run, MCP approvals), then resumes the loop. */
export function answerPending(spec: EndpointSpec, answers: Record<string, Answer>) {
  const pending = get().pending || [];
  for (const call of pending) {
    const { result, is_error } = answers[call.id] ?? { result: { output: "" }, is_error: false };
    set((s) => ({ messages: [...s.messages, { type: "tool_result", tool_call_id: call.id, result, is_error }] }));
    push({ kind: "tool_result", by: "you", name: call.name, result, is_error });
  }
  set({ pending: null });
  void converse(spec, { question: null });
}

export function sendMessage(spec: EndpointSpec) {
  const values = readValues(spec);
  const text = values.message ? String(values.message) : "";
  if (!text) return;
  void converse(spec, { question: { text, files: (values.attach as FileData[]) || [] } });
}

export function demo(spec: EndpointSpec) {
  useForms.getState().setValue(spec.id, "message", DEMO_QUESTION);
  void converse(spec, {
    question: { text: DEMO_QUESTION, files: [] },
    overrides: { page_tools: true, system_prompt: DEMO_SYSTEM },
    label: "(tool-use demo)",
  });
}

// One attempt with a short deadline: a slow answer comes back as 504
// provider_timeout instead of being retried twice in silence.
export function failFast(spec: EndpointSpec) {
  const values = readValues(spec);
  void converse(spec, {
    question: { text: values.message ? String(values.message) : FAIL_FAST_TEXT, files: (values.attach as FileData[]) || [] },
    overrides: { request_timeout_seconds: values.request_timeout_seconds || 0.5, retry_policy: "none", stream: false },
    label: "(fail-fast: one attempt, short deadline)",
  });
}

/** Resumes a turn the provider paused: the history goes back with no new message. */
export function continuePaused(spec: EndpointSpec) {
  set({ paused: false });
  void converse(spec, { question: null, label: "(continuing the paused turn)" });
}

export function resetHistory() {
  set({ messages: [], transcript: [], pending: null, paused: false });
  pane.clear();
  pane.write("muted", "Conversation history cleared.", "");
}
