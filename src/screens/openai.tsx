// The OpenAI-compatible routes: OpenAI's own request and response formats. They
// run through the same library calls as the native routes (profiles, fallbacks,
// routing, guardrails, cost events). An OpenAI SDK reaches them by changing one
// setting, base_url, as the snippet under each answer shows.
//
// Streams come in OpenAI's two formats: chat completion chunks ending with
// `data: [DONE]`, and the Responses API's named events ending with
// `response.completed`. Both carry the gateway's `ai_api_unified` outcome
// (engine, model, usd_cost) on the last frame, and both send `: keepalive`
// comments while an engine that does not stream natively works.

import { connection } from "@/stores/connection";
import { events, headersFor, json, responseHeaders, send } from "@/lib/http";
import { pretty } from "@/lib/format";
import { pane } from "@/stores/response";
import { Answer, CodeBlock, Disclosure } from "@/components/app/CodeBlock";
import { DataTable } from "@/components/app/DataTable";
import { Note } from "@/components/app/Section";
import type { AfterContext, Body, FileData, Suggestion, Values } from "@/endpoints/types";

const OPENAI_BASE = "/openai/v1";
type Kind = "chat" | "responses" | "embeddings";

// --- Model ids ----------------------------------------------------------------

let modelIds: Promise<string[]> | null = null;
let modelBase: string | null = null;

export async function modelSuggestions(kind: "chat" | "embeddings" = "chat"): Promise<Suggestion[]> {
  if (!modelIds || modelBase !== connection.base()) {
    modelBase = connection.base();
    const asked = send({ id: "openai-models", profile: true }, { method: "GET", path: `${OPENAI_BASE}/models` })
      .then((r) => json<{ data: { id: string }[] }>(r))
      .then((d) => d.data.map((m) => m.id));
    // Keep only an answer, so a failed read is asked again next time.
    asked.catch(() => {
      if (modelIds === asked) modelIds = null;
    });
    modelIds = asked;
  }
  const ids = await modelIds;
  return ids
    .filter((id) => (kind === "embeddings" ? /embed|^google-gemini$|^openai$|^bedrock$/.test(id) : !/embed/.test(id)))
    .map((id) => ({ value: id }));
}

// --- Building requests --------------------------------------------------------

function userContent(text: unknown, files: unknown): unknown {
  const list = (files as FileData[] | null) || [];
  if (!list.length) return text;
  const parts: Body[] = [{ type: "text", text }];
  for (const f of list) {
    const url = `data:${f.mime_type};base64,${f.data}`;
    if (f.mime_type.startsWith("image/")) parts.push({ type: "image_url", image_url: { url } });
    else parts.push({ type: "file", file: { file_data: url, filename: f.filename || "attachment" } });
  }
  return parts;
}

// tool_choice as a word (auto, none, required) or a function's name, in each
// route's own format for a named function.
function toolChoice(value: unknown, kind: "chat" | "responses"): unknown {
  if (!value) return undefined;
  const v = String(value);
  if (["auto", "none", "required"].includes(v)) return v;
  return kind === "chat" ? { type: "function", function: { name: v } } : { type: "function", name: v };
}

const given = (x: unknown) => x !== null && x !== undefined && x !== "";

export function buildChat(values: Values, body: Body): Body {
  const messages: Body[] = [];
  if (values.system) messages.push({ role: "system", content: values.system });
  messages.push({ role: "user", content: userContent(values.message, values.attach) });
  const out: Body = { model: values.model, messages };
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

export function buildResponses(values: Values, body: Body): Body {
  const out: Body = { model: values.model, input: values.input };
  if (values.instructions) out.instructions = values.instructions;
  if (values.stream) out.stream = true;
  if (values.max_output_tokens) out.max_output_tokens = values.max_output_tokens;
  if (given(values.temperature)) out.temperature = values.temperature;
  if (given(values.top_p)) out.top_p = values.top_p;
  if (values.reasoning_effort || values.reasoning_summary) {
    const reasoning: Body = {};
    if (values.reasoning_effort) reasoning.effort = values.reasoning_effort;
    if (values.reasoning_summary) reasoning.summary = "auto";
    out.reasoning = reasoning;
  }
  if (body.text_format) out.text = { format: body.text_format };
  if (body.tools) out.tools = body.tools;
  if (values.tool_choice) out.tool_choice = toolChoice(values.tool_choice, "responses");
  if (values.safety_identifier) out.safety_identifier = values.safety_identifier;
  return out;
}

export function buildEmbeddings(values: Values): Body {
  const inputs = (values.input as string[]) || [];
  return { model: values.model, input: inputs.length === 1 ? inputs[0] : inputs, encoding_format: values.encoding_format || "float" };
}

// --- The SDK snippet ----------------------------------------------------------

// JSON is nearly Python; booleans and null are not.
function py(value: unknown, indent = 4): string {
  return JSON.stringify(value, null, indent)
    .replace(/\btrue\b/g, "True")
    .replace(/\bfalse\b/g, "False")
    .replace(/\bnull\b/g, "None");
}

export function snippetCode(kind: Kind, body: Body): string {
  const args = Object.entries(body)
    .filter(([k]) => !["metadata", "include_reasoning"].includes(k))
    .map(([k, v]) => `    ${k}=${py(v).replace(/\n/g, "\n    ")},`);
  const extra = body.include_reasoning ? ['    extra_body={"include_reasoning": True},'] : [];
  if (body.metadata) args.push(`    metadata=${py(body.metadata).replace(/\n/g, "\n    ")},`);
  const call = { chat: "client.chat.completions.create", responses: "client.responses.create", embeddings: "client.embeddings.create" }[
    kind
  ];
  const read = {
    chat: body.stream
      ? 'for chunk in response:\n    if chunk.choices and chunk.choices[0].delta.content:\n        print(chunk.choices[0].delta.content, end="")'
      : 'print(response.choices[0].message.content)\nprint(response.model_extra["ai_api_unified"])  # engine, model, usd_cost',
    responses: body.stream
      ? 'for event in response:\n    if event.type == "response.output_text.delta":\n        print(event.delta, end="")'
      : 'print(response.output_text)\nprint(response.model_extra["ai_api_unified"])',
    embeddings: "print(len(response.data), len(response.data[0].embedding))",
  }[kind];
  const attribution = headersFor({ profile: true });
  const headers = ["X-Caller-Id", "X-Project-Id", "X-Team-Id", "X-Session-Id", "X-Workflow-Id", "X-Model-Profile"]
    .filter((name) => attribution[name])
    .map((name) => `"${name}": "${attribution[name]}"`);
  return [
    "import os",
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
  ]
    .filter((line) => line !== null)
    .join("\n");
}

function Snippet({ kind, request }: { kind: Kind; request: Body | null }) {
  if (!request) return null;
  return (
    <Disclosure title="The same call from the OpenAI Python SDK">
      <CodeBlock code={snippetCode(kind, request)} language="python" />
    </Disclosure>
  );
}

// --- After a buffered answer --------------------------------------------------

interface ChatMessage {
  content?: string;
  reasoning_content?: string;
  tool_calls?: unknown[];
}

export function afterChat(body: Body, { request }: AfterContext) {
  const choices = body.choices as { message?: ChatMessage }[] | undefined;
  if (!choices) return null;
  const message = choices[0]?.message;
  return (
    <div className="space-y-3">
      {message?.reasoning_content && (
        <Disclosure title="reasoning_content">
          <CodeBlock code={message.reasoning_content} />
        </Disclosure>
      )}
      {message?.content && <Answer>{message.content}</Answer>}
      {message?.tool_calls && <CodeBlock code={pretty(message.tool_calls)} language="tool_calls" />}
      <Snippet kind="chat" request={request} />
    </div>
  );
}

interface OutputItem {
  type: string;
  content?: { type: string; text?: string }[];
}

export function afterResponses(body: Body, { request }: AfterContext) {
  const output = body.output as OutputItem[] | undefined;
  if (!output) return null;
  const text = output
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content || [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text)
    .join("");
  const reasoning = output.filter((item) => item.type === "reasoning");
  const calls = output.filter((item) => item.type === "function_call");
  return (
    <div className="space-y-3">
      <Note>output items: {output.map((i) => i.type).join(", ") || "none"}</Note>
      {reasoning.length > 0 && (
        <Disclosure title="reasoning item">
          <CodeBlock code={pretty(reasoning)} />
        </Disclosure>
      )}
      {text && <Answer>{text}</Answer>}
      {calls.length > 0 && <CodeBlock code={pretty(calls)} language="function_call items" />}
      <Snippet kind="responses" request={request} />
    </div>
  );
}

interface Vector {
  index: number;
  embedding: number[] | string;
}

export function afterEmbeddings(body: Body, { request }: AfterContext) {
  const data = body.data as Vector[] | undefined;
  if (!data) return null;
  const first = data[0];
  const packed = first && typeof first.embedding === "string";
  // A base64 float32 vector is four bytes a dimension, three bytes per four characters.
  const dims = first
    ? typeof first.embedding === "string"
      ? Math.round((first.embedding.length * 3) / 4 / 4)
      : first.embedding.length
    : 0;
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {data.length} vector(s) of {dims} dimensions from <code className="text-xs">{String(body.model)}</code>
        {packed ? " (base64 float32)" : ""}.
      </p>
      <DataTable
        columns={[
          { label: "index", value: (d: Vector) => d.index, numeric: true },
          {
            label: "first values",
            value: (d) => (
              <code className="text-xs">
                {typeof d.embedding === "string"
                  ? `${d.embedding.slice(0, 40)}…`
                  : `${d.embedding
                      .slice(0, 5)
                      .map((x) => x.toFixed(4))
                      .join(", ")}, …`}
              </code>
            ),
          },
        ]}
        rows={data}
      />
      <Snippet kind="embeddings" request={request} />
    </div>
  );
}

export function afterModels(body: Body) {
  const data = body.data as { id: string }[] | undefined;
  if (!data) return null;
  // Every id belongs to the gateway, so group by the engine the id names.
  const byEngine = new Map<string, string[]>();
  for (const m of data) {
    const engine = m.id.split(":")[0];
    if (!byEngine.has(engine)) byEngine.set(engine, []);
    if (m.id.includes(":")) byEngine.get(engine)!.push(m.id.slice(engine.length + 1));
  }
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {data.length} model ids across {byEngine.size} engines. Chat and embeddings accept any of them as model; a bare engine means its
        default model.
      </p>
      <DataTable
        columns={[
          { label: "engine", value: (r: [string, string[]]) => <code className="text-xs">{r[0]}</code> },
          { label: "models", value: (r) => r[1].length, numeric: true },
          {
            label: "examples",
            value: (r) => (
              <span className="text-xs text-muted-foreground">{r[1].slice(0, 6).join(", ") + (r[1].length > 6 ? ", …" : "")}</span>
            ),
          },
        ]}
        rows={[...byEngine.entries()]}
      />
    </div>
  );
}

// --- Streams ------------------------------------------------------------------

export async function renderStream(
  response: Response,
  started: number,
  { kind, request }: { kind: "chat" | "responses"; request: Body | null },
): Promise<Body | null> {
  let text = "";
  let reasoning = "";
  let frames = 0;
  let keepalives = 0;
  let final: Body | null = null; // the frame or response carrying ai_api_unified
  let failure: Body | null = null;
  const types = new Map<string, number>();
  const toolCalls: unknown[] = [];
  const bump = (t: string) => types.set(t, (types.get(t) || 0) + 1);

  pane.status("pending", "stream open…");
  pane.out("");
  const show = () => pane.out((reasoning ? `[reasoning]\n${reasoning}\n\n[answer]\n` : "") + text);

  for await (const { event, data } of events(response)) {
    const ms = Math.round(performance.now() - started);
    if (event === "comment") {
      keepalives += 1;
      pane.status(
        "pending",
        `waiting… ${keepalives} keepalive(s), ${ms} ms — no text yet: the model is thinking or running a tool, or this engine sends its answer whole`,
      );
      continue;
    }
    frames += 1;
    const d = (data && typeof data === "object" ? data : {}) as Body;
    if (kind === "chat") {
      if (data === "[DONE]") {
        types.set("[DONE]", 1);
        break;
      }
      if (d.error) {
        failure = d;
        break;
      }
      bump("chat.completion.chunk");
      const choice = (d.choices as { delta?: { content?: string; reasoning_content?: string; tool_calls?: unknown[] } }[] | undefined)?.[0];
      if (choice?.delta) {
        if (choice.delta.content) text += choice.delta.content;
        if (choice.delta.reasoning_content) reasoning += choice.delta.reasoning_content;
        if (choice.delta.tool_calls) toolCalls.push(...choice.delta.tool_calls);
      }
      if (d.ai_api_unified) final = d;
    } else {
      const type = String(d.type || event);
      bump(type);
      if (type === "response.output_text.delta") text += String(d.delta ?? "");
      else if (type === "response.reasoning_summary_text.delta" || type === "response.reasoning_text.delta")
        reasoning += String(d.delta ?? "");
      else if (type === "response.output_item.done" && (d.item as Body | undefined)?.type === "function_call") toolCalls.push(d.item);
      else if (type === "response.completed") final = d.response as Body;
      else if (type === "response.failed" || type === "error") failure = d;
    }
    pane.status("pending", `streaming… ${frames} frames, ${ms} ms`);
    show();
  }

  const ms = Math.round(performance.now() - started);
  if (failure) {
    pane.status("err", `stream failed after ${frames} frames`);
    pane.out(`${text}\n\n--- error ---\n${pretty(failure)}`);
  } else {
    pane.status("ok", `stream complete → ${frames} frames, ${keepalives} keepalive(s), ${ms} ms`);
    pane.result(response.status, ms);
    if (toolCalls.length) pane.out(`${text}\n\n--- tool calls ---\n${pretty(toolCalls)}`);
  }
  // On a failure too: what the provider billed, and the request's id.
  pane.chips(final || failure || {}, responseHeaders(response));
  const outcome = final?.ai_api_unified;
  pane.extra(
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {[...types.entries()].map(([t, n]) => (
          <code key={t} className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
            {t} ×{n}
          </code>
        ))}
      </div>
      {outcome != null && (
        <>
          <Note>The outcome object came in the last frame.</Note>
          <CodeBlock code={pretty(outcome)} language="ai_api_unified" />
        </>
      )}
      <Snippet kind={kind} request={request} />
    </div>,
  );
  if (failure) {
    const err = failure.error as { code?: string; type?: string } | undefined;
    return { error: err?.code || err?.type || "stream_error" };
  }
  return final ? { ...final, model: (outcome as Body | undefined)?.model ?? final.model } : { usd_cost: null };
}
