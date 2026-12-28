// Who a call is made for: the "Acting as" settings.
//
// Gateway 1.45 takes a `tags` object on every route that calls a model. The
// library writes each tag onto every event the call logs, cost events
// included, as tag_<name>. The console sends two on every call, the same two
// the sample console uses, so spend splits per customer and per project:
//
//   customer_id   which of your customers the call served
//   project_name  which of your products made it
//
// The second is not `project`: the gateway sets that tag itself and refuses
// it from a client. Attribution headers are older and coarser; they feed the
// gateway's own rollups. X-Model-Profile runs a call on a registered user's
// own provider keys.

import { create } from "zustand";
import { persist } from "zustand/middleware";

// Tag names the gateway refuses from a client, checked here so a mistake
// shows while typing. The request still goes out, so the 400 can be seen.
const RESERVED = new Set([
  "team",
  "project",
  "run_id",
  "profile_id",
  "credential_ref",
  "tenant",
  "purpose",
  "caller_id",
  "session_id",
  "workflow_id",
  "request_id",
  "service",
  "config_id",
  "config_version",
  "config_env",
  "route_id",
  "route_tier",
  "route_method",
  "router_role",
  "candidate_index",
  "model_pin",
  "classifier_role",
  "guardrail_check",
  "guardrail_flags",
  "speech_session_id",
]);
const NAME = /^[a-z0-9_]{1,64}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

export const HEADER_FIELDS = [
  { key: "callerId", header: "X-Caller-Id", hint: "your end user; lands as caller_id" },
  { key: "sessionId", header: "X-Session-Id", hint: "tag_session_id" },
  { key: "workflowId", header: "X-Workflow-Id", hint: "tag_workflow_id" },
  { key: "teamId", header: "X-Team-Id", hint: "the rollups' team" },
  { key: "projectId", header: "X-Project-Id", hint: "the rollups' project" },
] as const;

type HeaderKey = (typeof HEADER_FIELDS)[number]["key"];

export interface ContextValues extends Record<HeaderKey, string> {
  customers: string;
  projects: string;
  customer: string;
  project: string;
  extra: string;
  profile: string;
  /** What the calls are for: `purpose`, a field of its own on their cost events. */
  purpose: string;
  mirror: boolean;
}

interface ContextState extends ContextValues {
  update: (patch: Partial<ContextValues>) => void;
}

export const useActingAs = create<ContextState>()(
  persist(
    (set) => ({
      customers: "cus_acme, cus_globex",
      projects: "support-bot, doc-search",
      customer: "cus_acme",
      project: "support-bot",
      extra: "",
      callerId: "",
      sessionId: "",
      workflowId: "",
      teamId: "",
      projectId: "",
      profile: "",
      purpose: "",
      mirror: true,
      update: (patch) => set(patch),
    }),
    { name: "console.acting-as", partialize: ({ update: _update, ...values }) => values },
  ),
);

export function list(text: string): string[] {
  return String(text || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function checkTag(name: string, value: unknown): string | null {
  if (!NAME.test(name)) return `"${name}": names are 1 to 64 characters: lowercase letters, digits, or "_"`;
  if (RESERVED.has(name)) return `"${name}" belongs to the service, which refuses it from a client`;
  const text = String(value);
  if (!text.trim()) return `"${name}" is blank`;
  if (text.length > 128) return `"${name}" is over 128 characters`;
  if (CONTROL.test(text)) return `"${name}" holds a control character`;
  return null;
}

function parseExtra(text: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const pair of list(text)) {
    const at = pair.indexOf("=");
    if (at < 1) continue;
    tags[pair.slice(0, at).trim()] = pair.slice(at + 1).trim();
  }
  return tags;
}

export type Tags = Record<string, string>;

export function tagsOf(v: ContextValues): Tags | null {
  const out: Tags = {};
  if (v.customer) out.customer_id = v.customer;
  if (v.project) out.project_name = v.project;
  Object.assign(out, parseExtra(v.extra));
  return Object.keys(out).length ? out : null;
}

export function problemsOf(v: ContextValues): string[] {
  const all = tagsOf(v) || {};
  const found: string[] = [];
  if (Object.keys(all).length > 20) found.push("more than 20 tags");
  for (const [name, value] of Object.entries(all)) {
    const problem = checkTag(name, value);
    if (problem) found.push(problem);
  }
  if (v.purpose.trim().length > 128) found.push("the purpose is over 128 characters");
  return found;
}

// With "mirror" on, the customer also goes out as X-Caller-Id and the project
// as X-Project-Id unless set by hand. That way GET /v1/costs/summary splits
// spend the way Observability does. Tags never move spend between rollup
// groups.
export function attributionHeadersOf(v: ContextValues): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { key, header } of HEADER_FIELDS) {
    const value = String(v[key] || "").trim();
    if (value) out[header] = value;
  }
  if (v.mirror) {
    if (!out["X-Caller-Id"] && v.customer) out["X-Caller-Id"] = v.customer;
    if (!out["X-Project-Id"] && v.project) out["X-Project-Id"] = v.project;
  }
  return out;
}

// Plain accessors for code outside React.
export const actingAs = {
  tags: () => tagsOf(useActingAs.getState()),
  problems: () => problemsOf(useActingAs.getState()),
  headers: () => attributionHeadersOf(useActingAs.getState()),
  profile: () => useActingAs.getState().profile.trim() || null,
  purpose: () => useActingAs.getState().purpose.trim() || null,
  customers: () => list(useActingAs.getState().customers),
  projects: () => list(useActingAs.getState().projects),
  setProfile: (profile: string | null) => useActingAs.getState().update({ profile: profile || "" }),
};
