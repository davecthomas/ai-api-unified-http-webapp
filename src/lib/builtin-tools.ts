// Built-in tools: tools the provider defines and runs during the call, such
// as web search or a code sandbox. A request names them in `builtin_tools`.
//
// Nothing here lists tools, providers, or options. The gateway reports, per
// model, the kinds that model has and the deployment allows, each with a
// description and its options (GET /v1/models, capabilities.
// builtin_tool_specs, from gateway 2.1.0). The picker draws from that, so a
// kind the library adds later appears without a change here. The only names
// fixed below are the request's own fields: max_uses and the two domain lists
// are typed fields of an entry, every other option travels in `options`, an
// MCP entry names its `server`, and a file search entry its `store`.

import { connection } from "@/stores/connection";
import { json } from "@/lib/http";
import { parseJson } from "@/lib/format";

export type OptionType = "string" | "integer" | "number" | "boolean" | "string_list" | "object";

export interface ToolOptionSpec {
  name: string;
  type: OptionType | string;
  required: boolean;
  description: string;
}

export interface ToolSpec {
  kind: string;
  /** "provider": the provider runs it. "caller": the turn asks the caller to. */
  runs_on: "provider" | "caller" | string;
  provider_type?: string;
  description: string;
  options: ToolOptionSpec[];
  /** Whether it can share a turn with the request's own `tools`. */
  with_own_tools: boolean;
  beta: boolean;
}

export interface ModelTools {
  engine: string;
  model: string;
  /** Null when the gateway predates built-in tools (before 2.1.0). */
  specs: Record<string, ToolSpec> | null;
  mcpServers: string[];
  fileStores: string[];
}

/** One option as the form holds it: its type travels with it, so the body can be built offline. */
export interface HeldOption {
  type: string;
  value: string;
}

export interface Picked {
  options: Record<string, HeldOption>;
  /** MCP: the deployment's servers this call may use. */
  servers?: string[];
  /** File search: the deployment's store this call reads. */
  store?: string;
}

/** What the form holds: the kinds picked, in the order picked. */
export type Selection = Record<string, Picked>;

export type ToolEntry = string | Record<string, unknown>;

/** Fields an entry carries itself; any other option goes in `options`. */
const TYPED = new Set(["max_uses", "allowed_domains", "blocked_domains"]);

// ── The catalogue ────────────────────────────────────────────────────────────

const seen = new Map<string, ModelTools>();
const keyOf = (base: string, engine: string, model: string) => `${base}|${engine}|${model}`;

interface ModelsBody {
  engine?: string;
  model?: string;
  capabilities?: { builtin_tool_specs?: Record<string, ToolSpec>; mcp_servers?: string[]; file_search_stores?: string[] };
}

export async function fetchModelTools(base: string, engine: string, model: string): Promise<ModelTools> {
  const query = new URLSearchParams({ engine });
  if (model) query.set("model", model);
  const response = await fetch(`${base}/v1/models?${query}`, { headers: { authorization: `Bearer ${connection.apiKey()}` } });
  const body = await json<ModelsBody>(response);
  const caps = body.capabilities ?? {};
  const tools: ModelTools = {
    engine: body.engine ?? engine,
    model: body.model ?? model,
    specs: caps.builtin_tool_specs ?? null,
    mcpServers: caps.mcp_servers ?? [],
    fileStores: caps.file_search_stores ?? [],
  };
  seen.set(keyOf(base, engine, model), tools);
  return tools;
}

/** The tools last fetched for this engine and model, for checks made outside React. */
export function cachedTools(engine: string, model: string): ModelTools | undefined {
  return seen.get(keyOf(connection.base(), engine, model));
}

/** The kinds a page can offer: the provider runs them. Caller-run kinds need code to answer them. */
export function providerTools(specs: Record<string, ToolSpec> | null): ToolSpec[] {
  return Object.values(specs ?? {}).filter((s) => s.runs_on === "provider");
}

export function callerTools(specs: Record<string, ToolSpec> | null): ToolSpec[] {
  return Object.values(specs ?? {}).filter((s) => s.runs_on !== "provider");
}

// ── Words ────────────────────────────────────────────────────────────────────

const ACRONYMS: Record<string, string> = { mcp: "MCP", url: "URL", id: "ID", ids: "IDs" };

/** "web_search" → "Web search"; "mcp" → "MCP". */
export function kindLabel(kind: string): string {
  const words = kind.split(/[_-]+/).filter(Boolean);
  return words.map((w, i) => ACRONYMS[w] ?? (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" ");
}

export const optionLabel = kindLabel;

// ── The form's value ─────────────────────────────────────────────────────────

export function parseSelection(raw: unknown): Selection {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Selection;
  const parsed = parseJson<Selection>(String(raw ?? ""));
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

export function serialize(selection: Selection): string {
  return Object.keys(selection).length ? JSON.stringify(selection) : "";
}

const blank = (v: string | undefined) => !v || !v.trim();

function listOf(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** An option's value as the request carries it; undefined leaves it out. */
export function convert(type: string, value: string): unknown {
  if (blank(value)) return undefined;
  const text = value.trim();
  switch (type) {
    case "integer":
    case "number":
      return Number(text);
    case "boolean":
      return text === "true";
    case "string_list": {
      const items = listOf(text);
      // An empty list is refused: to a provider it would mean no filter.
      return items.length ? items : undefined;
    }
    case "object":
      return parseJson<unknown>(text);
    default:
      return text;
  }
}

/** The request's `builtin_tools`: a bare kind when nothing is set, else an entry. */
export function toRequest(selection: Selection): ToolEntry[] {
  const out: ToolEntry[] = [];
  for (const [kind, picked] of Object.entries(selection)) {
    const typed: Record<string, unknown> = {};
    const options: Record<string, unknown> = {};
    for (const [name, held] of Object.entries(picked.options ?? {})) {
      const value = convert(held.type, held.value);
      if (value === undefined) continue;
      (TYPED.has(name) ? typed : options)[name] = value;
    }
    const rest = { ...typed, ...(Object.keys(options).length ? { options } : {}) };
    if (picked.servers) {
      // MCP is listed once per server.
      for (const server of picked.servers) out.push({ kind, server, ...rest });
    } else if (picked.store) {
      out.push({ kind, store: picked.store, ...rest });
    } else {
      out.push(Object.keys(rest).length ? { kind, ...rest } : kind);
    }
  }
  return out;
}

/**
 * Why this selection would be refused, in words, before it is sent. `tools`
 * is the chosen model's list when the page has it; `ownTools` says the turn
 * also offers the caller's own tools.
 */
export function problems(selection: Selection, tools?: ModelTools, ownTools = false): string[] {
  const out: string[] = [];
  for (const [kind, picked] of Object.entries(selection)) {
    const label = kindLabel(kind);
    const spec = tools?.specs?.[kind];
    if (tools?.specs && !spec) {
      out.push(`${label} isn't offered on ${tools.model || tools.engine}. Turn it off, or pick a model that has it.`);
      continue;
    }
    if (spec && ownTools && !spec.with_own_tools)
      out.push(`${label} can't share a turn with your own tools on ${tools?.model}. Turn one of them off.`);
    for (const option of spec?.options ?? []) {
      if (option.required && blank(picked.options?.[option.name]?.value)) out.push(`${label} needs ${optionLabel(option.name)}.`);
    }
    for (const [name, held] of Object.entries(picked.options ?? {})) {
      if (blank(held.value)) continue;
      const text = held.value.trim();
      const what = `${label}: ${optionLabel(name)}`;
      if (held.type === "integer" && !/^-?\d+$/.test(text)) out.push(`${what} must be a whole number.`);
      else if (held.type === "number" && !Number.isFinite(Number(text))) out.push(`${what} must be a number.`);
      else if (name === "max_uses" && Number(text) < 1) out.push(`${what} must be at least 1.`);
      else if (held.type === "object") {
        const parsed = parseJson<unknown>(text);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) out.push(`${what} must be a JSON object.`);
      } else if (held.type === "string_list" && name.endsWith("domains") && listOf(text).some((d) => d.includes("/")))
        out.push(`${what} takes bare domains, such as pypi.org, with no https:// or path.`);
    }
    const lists = ["allowed_domains", "blocked_domains"].filter((n) => !blank(picked.options?.[n]?.value));
    if (lists.length === 2) out.push(`${label}: set allowed domains or blocked domains, not both.`);
    if (picked.servers && !picked.servers.length) out.push(`${label} needs at least one server.`);
    if (picked.store !== undefined && blank(picked.store)) out.push(`${label} needs a file store.`);
  }
  return out;
}

/**
 * Keeps only what the chosen model offers: the kinds it has, and the options
 * each of those takes. Returns what was dropped, for a note.
 */
/**
 * What a new model keeps of a choice. Caller-run kinds stay only where the
 * caller can answer them (a conversation turn), never on a completion.
 */
export function prune(selection: Selection, tools: ModelTools, callerRun = false): { kept: Selection; dropped: string[] } {
  if (!tools.specs) return { kept: selection, dropped: [] };
  const kept: Selection = {};
  const dropped: string[] = [];
  for (const [kind, picked] of Object.entries(selection)) {
    const spec = tools.specs[kind];
    if (!spec || (spec.runs_on !== "provider" && !callerRun)) {
      dropped.push(kindLabel(kind));
      continue;
    }
    const names = new Set(spec.options.map((o) => o.name));
    const options: Record<string, HeldOption> = {};
    for (const [name, held] of Object.entries(picked.options ?? {})) {
      if (names.has(name)) options[name] = held;
      else if (!blank(held.value)) dropped.push(`${kindLabel(kind)}'s ${optionLabel(name)}`);
    }
    const servers = picked.servers?.filter((s) => tools.mcpServers.includes(s));
    const store = picked.store && tools.fileStores.includes(picked.store) ? picked.store : picked.store === undefined ? undefined : "";
    kept[kind] = { options, ...(servers ? { servers } : {}), ...(store !== undefined ? { store } : {}) };
  }
  return { kept, dropped };
}

/** A fresh pick of a kind: MCP and file search start with their resource unchosen. */
export function startPick(spec: ToolSpec, tools: ModelTools): Picked {
  const picked: Picked = { options: {} };
  if (spec.kind === "mcp") picked.servers = tools.mcpServers.length === 1 ? [...tools.mcpServers] : [];
  if (spec.kind === "file_search") picked.store = tools.fileStores.length === 1 ? tools.fileStores[0] : "";
  return picked;
}

// ── What came back ───────────────────────────────────────────────────────────

export interface ToolFile {
  mime_type?: string | null;
  data?: string | null;
  file_id?: string | null;
  container_id?: string | null;
  name?: string | null;
}

export interface ToolCallRecord {
  id?: string | null;
  kind: string;
  ok: boolean;
  input: Record<string, unknown>;
  output?: string | null;
  files: ToolFile[];
}

export interface ToolResults {
  uses: Record<string, number>;
  sources: { url: string; title?: string | null }[];
  calls: ToolCallRecord[];
  /** builtin_tool_usd: the tools' fee in dollars, inside the call's cost. Null when no fee applies or it could not be priced. */
  fee: string | number | null | undefined;
  /** usd_cost: the whole call's cost, null when something in it has no price. Undefined when the body has none (an error). */
  cost: string | number | null | undefined;
}

type Loose = Record<string, unknown>;

/** The built-in tool fields of a completion, a turn, or an error that carries them. Null when it has none. */
export function resultsOf(body: unknown): ToolResults | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Loose;
  const uses = (b.builtin_tool_uses && typeof b.builtin_tool_uses === "object" ? b.builtin_tool_uses : {}) as Record<string, number>;
  const sources = Array.isArray(b.sources) ? (b.sources as ToolResults["sources"]) : [];
  const calls = Array.isArray(b.builtin_tool_calls) ? (b.builtin_tool_calls as ToolCallRecord[]) : [];
  if (!Object.keys(uses).length && !sources.length && !calls.length) return null;
  return { uses, sources, calls, fee: b.builtin_tool_usd as ToolResults["fee"], cost: b.usd_cost as ToolResults["cost"] };
}

/** A link only for http and https: a source or a tool's output is the open web's text. */
export function safeHref(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

const IMAGE = /^image\/(png|jpeg|gif|webp)$/;
const MIME = /^[\w.+-]+\/[\w.+-]+$/;

/** A data URL for a file the tool returned inline, or null; images separately, so only they are drawn. */
export function fileUrl(file: ToolFile): { href: string; image: boolean } | null {
  const mime = (file.mime_type || "").toLowerCase();
  if (!file.data || !MIME.test(mime) || !/^[A-Za-z0-9+/=\s]+$/.test(file.data)) return null;
  return { href: `data:${mime};base64,${file.data.replace(/\s/g, "")}`, image: IMAGE.test(mime) };
}
