// Who a call is made for: the "Acting as" panel.
//
// Gateway 1.45 takes a `tags` object on every route that calls a model, and
// the library writes each tag onto every event the call logs, cost events
// included, as tag_<name>. This page sends two of them on every call, the same
// two the sample console uses, so spend can be split per customer and per
// project:
//
//   customer_id   which of your customers the call served
//   project_name  which of your products made it
//
// The second is not `project` because the gateway sets that tag itself (from
// X-Project-Id, or a run grant) and refuses it from a client.
//
// The attribution headers are older and coarser: they feed the gateway's own
// cost rollups (user, team, project), which a tag never moves spend between.
// X-Model-Profile runs the call on a registered user's own provider keys.

import { h, store, save } from "./dom.js";

// The gateway refuses these tag names, so a client cannot overwrite what the
// service or the library sets. Checked here so the mistake shows while typing;
// the request still goes out, so the gateway's own 400 can be seen too.
const RESERVED = new Set([
  "team", "project", "run_id", "profile_id", "credential_ref", "tenant",
  "purpose", "caller_id", "session_id", "workflow_id", "request_id",
  "service", "config_id", "config_version", "config_env", "route_id",
  "route_tier", "route_method", "router_role", "candidate_index",
  "model_pin", "classifier_role", "guardrail_check", "guardrail_flags",
  "speech_session_id",
]);
const NAME = /^[a-z0-9_]{1,64}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

const HEADERS = [
  ["callerId", "X-Caller-Id", "your end user; lands as caller_id, prefixed with the key's label"],
  ["sessionId", "X-Session-Id", "tag_session_id"],
  ["workflowId", "X-Workflow-Id", "tag_workflow_id"],
  ["teamId", "X-Team-Id", "the rollups' team"],
  ["projectId", "X-Project-Id", "the rollups' project"],
];

const defaults = {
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
  mirror: true,
};

const state = { ...defaults, ...store("context", {}) };

function list(text) {
  return String(text || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function checkTag(name, value) {
  if (!NAME.test(name)) {
    return `"${name}": names are 1 to 64 lowercase letters, digits or underscores`;
  }
  if (RESERVED.has(name)) return `"${name}" is set by the service and refused from a client`;
  const text = String(value);
  if (!text.trim()) return `"${name}" is blank`;
  if (text.length > 128) return `"${name}" is over 128 characters`;
  if (CONTROL.test(text)) return `"${name}" holds a control character`;
  return null;
}

function parseExtra(text) {
  const tags = {};
  for (const pair of list(text)) {
    const at = pair.indexOf("=");
    if (at < 1) continue;
    tags[pair.slice(0, at).trim()] = pair.slice(at + 1).trim();
  }
  return tags;
}

// The tags a call sends, or null for none.
export function tags() {
  const out = {};
  if (state.customer) out.customer_id = state.customer;
  if (state.project) out.project_name = state.project;
  Object.assign(out, parseExtra(state.extra));
  return Object.keys(out).length ? out : null;
}

export function problems() {
  const all = tags() || {};
  const found = [];
  if (Object.keys(all).length > 20) found.push("more than 20 tags");
  for (const [name, value] of Object.entries(all)) {
    const problem = checkTag(name, value);
    if (problem) found.push(problem);
  }
  return found;
}

export function customer() {
  return state.customer || null;
}

export function project() {
  return state.project || null;
}

export function customers() {
  return list(state.customers);
}

export function projects() {
  return list(state.projects);
}

export function profile() {
  return state.profile.trim() || null;
}

export function setProfile(id) {
  state.profile = id || "";
  persist();
  render();
}

// Attribution headers for a call. Empty fields send nothing.
//
// With "mirror" on, the customer also goes out as X-Caller-Id and the project
// as X-Project-Id, unless those fields are filled in by hand. Tags never move
// spend between the gateway's rollup groups (user, team, project, key,
// model), so this is what makes GET /v1/costs/summary split spend the same way
// the observability tab does.
export function attributionHeaders() {
  const out = {};
  for (const [key, header] of HEADERS) {
    const value = String(state[key] || "").trim();
    if (value) out[header] = value;
  }
  if (state.mirror) {
    if (!out["X-Caller-Id"] && state.customer) out["X-Caller-Id"] = state.customer;
    if (!out["X-Project-Id"] && state.project) out["X-Project-Id"] = state.project;
  }
  return out;
}

function persist() {
  save("context", state);
  listeners.forEach((fn) => fn());
}

const listeners = new Set();
export function onContextChange(fn) {
  listeners.add(fn);
}

// --- Panel -----------------------------------------------------------------

const root = document.getElementById("acting");

function picker(label, hint, options, value, noneLabel, onchange) {
  const select = h(
    "select",
    { onchange: (e) => onchange(e.target.value) },
    h("option", { value: "", text: noneLabel }),
    options.map((o) => h("option", { value: o, text: o })),
  );
  select.value = options.includes(value) ? value : "";
  return h("label", {}, h("span", { class: "field-label", text: label }, h("small", { text: ` ${hint}` })), select);
}

function text(key, label, hint, placeholder = "") {
  const input = h("input", {
    value: state[key] || "",
    placeholder,
    spellcheck: "false",
    autocomplete: "off",
    oninput: (e) => {
      state[key] = e.target.value;
      persist();
      renderStatus();
    },
  });
  return h(
    "label",
    {},
    h("span", { class: "field-label", text: label }, h("small", { text: hint ? ` ${hint}` : "" })),
    input,
  );
}

const status = h("p", { class: "note", id: "ctx-status" });

function renderStatus() {
  const found = problems();
  const sent = tags();
  const headers = attributionHeaders();
  status.className = found.length ? "note warn" : "note";
  const parts = [];
  parts.push(
    sent
      ? `Every model call carries tags ${JSON.stringify(sent)}.`
      : "Calls carry no tags.",
  );
  if (Object.keys(headers).length) {
    parts.push(`Headers: ${Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join(", ")}.`);
  }
  if (profile()) parts.push(`Runs on model profile "${profile()}" where the route takes one.`);
  if (found.length) parts.push(`The gateway will refuse: ${found.join("; ")}.`);
  status.textContent = parts.join(" ");
}

export function render() {
  const details = h(
    "details",
    { open: store("context.open", false) || undefined },
    h("summary", { text: "Tag lists, more tags, attribution headers, model profile" }),
    h(
      "div",
      { class: "grid" },
      text("customers", "Customers", "comma-separated, offered above"),
      text("projects", "Projects", "comma-separated, offered above"),
    ),
    text("extra", "More tags", "name=value, comma-separated", "feature=summaries, ab_bucket=b"),
    h("div", { class: "grid" }, HEADERS.slice(0, 3).map(([key, header, hint]) => text(key, header, hint))),
    h("div", { class: "grid" }, HEADERS.slice(3).map(([key, header, hint]) => text(key, header, hint))),
    text(
      "profile",
      "X-Model-Profile",
      "a profile registered under this key; sent only on the routes that take it",
    ),
  );
  details.addEventListener("toggle", () => save("context.open", details.open));

  root.replaceChildren(
    h("h2", { text: "Acting as" }),
    h(
      "div",
      { class: "grid" },
      picker("Customer", "tag customer_id", customers(), state.customer, "no customer", (v) => {
        state.customer = v;
        persist();
        renderStatus();
      }),
      picker("Project", "tag project_name", projects(), state.project, "no project", (v) => {
        state.project = v;
        persist();
        renderStatus();
      }),
    ),
    h(
      "label",
      { class: "checkbox-row" },
      (() => {
        const box = h("input", {
          type: "checkbox",
          onchange: (e) => {
            state.mirror = e.target.checked;
            persist();
            renderStatus();
          },
        });
        box.checked = Boolean(state.mirror);
        return box;
      })(),
      "Mirror into the gateway's rollups",
      h("small", {
        class: "optional",
        text: " — also send the customer as X-Caller-Id and the project as X-Project-Id, so GET /v1/costs/summary groups spend the same way",
      }),
    ),
    details,
    status,
  );
  // The pickers are rebuilt when a list changes, so a new customer can be
  // picked as soon as it is typed.
  details.querySelectorAll("input").forEach((input, index) => {
    if (index < 2) input.addEventListener("change", render);
  });
  renderStatus();
}
