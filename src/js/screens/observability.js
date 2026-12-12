// Observability by customer and project, from the page's own record.
//
// Every call this page makes is recorded with the tags it sent and the cost
// the response reported (js/ledger.js). This screen filters that record by
// customer, by project, or both, over a period, and totals calls, errors,
// tokens, and dollars per customer and per project, so picking a project shows
// which customers spent on it and picking a customer shows how their spend
// splits across projects. It mirrors the sample console's Observability
// screen, which reads the library's own event log the same way.
//
// The gateway keeps the authoritative record: each of these calls is a cost
// event in its sink with tag_customer_id and tag_project_name. The jq line at
// the bottom filters that sink the same way.

import { h, table, usd, store, save } from "../dom.js";
import * as ledger from "../ledger.js";
import * as context from "../context.js";

const ANY = "*";
const NONE = "-";

const filters = { customer: ANY, project: ANY, period: "session", show: "calls", ...store("obs.filters", {}) };

const PERIODS = [
  ["session", "this session"],
  ["today", "today"],
  ["week", "the last 7 days"],
  ["all", "every saved call"],
];
const SHOWS = [
  ["calls", "model calls"],
  ["cost", "priced calls"],
  ["errors", "errors"],
  ["all", "everything"],
];

function inPeriod(entry) {
  if (filters.period === "session") return entry.session === ledger.session();
  if (filters.period === "today") return new Date(entry.ts).toDateString() === new Date().toDateString();
  if (filters.period === "week") return entry.ts >= Date.now() - 7 * 86400000;
  return true;
}

function matches(entry, key, wanted) {
  if (wanted === ANY) return true;
  if (wanted === NONE) return !entry[key];
  return entry[key] === wanted;
}

function failed(entry) {
  return entry.status >= 400 || Boolean(entry.error);
}

function shown(entry) {
  if (filters.show === "calls") return Boolean(entry.engine) || entry.usd_cost !== null;
  if (filters.show === "cost") return entry.usd_cost !== null && entry.usd_cost !== undefined;
  if (filters.show === "errors") return failed(entry);
  return true;
}

function selected() {
  return ledger
    .all()
    .filter(inPeriod)
    .filter((e) => matches(e, "customer_id", filters.customer))
    .filter((e) => matches(e, "project_name", filters.project))
    .filter(shown);
}

// The request's whole cost when the gateway reported it, else the answering
// call's: usd_total includes failed attempts and a router's classifier.
function spend(entry) {
  const value = entry.usd_total ?? entry.usd_cost;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function totals(entries, key) {
  const groups = new Map();
  for (const entry of entries) {
    const name = entry[key] || "(none)";
    const g = groups.get(name) || { name, calls: 0, errors: 0, tokens: 0, usd: 0, unpriced: 0 };
    g.calls += 1;
    if (failed(entry)) g.errors += 1;
    g.tokens += entry.tokens || 0;
    g.usd += spend(entry);
    if (entry.engine && entry.usd_cost === null && !failed(entry)) g.unpriced += 1;
    groups.set(name, g);
  }
  return [...groups.values()].sort((a, b) => b.usd - a.usd || b.calls - a.calls);
}

const totalColumns = (label) => [
  { label, value: (g) => g.name },
  { label: "calls", value: (g) => g.calls, class: "num" },
  { label: "errors", value: (g) => g.errors, class: "num" },
  { label: "tokens", value: (g) => g.tokens.toLocaleString(), class: "num" },
  { label: "spend", value: (g) => usd(g.usd) + (g.unpriced ? ` (+${g.unpriced} unpriced)` : ""), class: "num" },
];

function select(key, options, onchange) {
  const node = h(
    "select",
    { onchange: (e) => onchange(e.target.value) },
    options.map(([value, label]) => h("option", { value, text: label })),
  );
  node.value = filters[key];
  return node;
}

function jqLine() {
  const clauses = [];
  if (filters.customer === NONE) clauses.push("(.tag_customer_id | not)");
  else if (filters.customer !== ANY) clauses.push(`.tag_customer_id == "${filters.customer}"`);
  if (filters.project === NONE) clauses.push("(.tag_project_name | not)");
  else if (filters.project !== ANY) clauses.push(`.tag_project_name == "${filters.project}"`);
  clauses.push('.event == "ai_api_request_cost"');
  return `jq -c 'select(${clauses.join(" and ")})' cost-events.jsonl`;
}

export function observability(container) {
  const known = (key, list) => {
    const seen = new Set(list);
    for (const e of ledger.all()) if (e[key]) seen.add(e[key]);
    return [...seen];
  };

  function render() {
    save("obs.filters", filters);
    const entries = selected();
    const spent = entries.reduce((sum, e) => sum + spend(e), 0);
    const errors = entries.filter(failed).length;

    const customers = known("customer_id", context.customers());
    const projects = known("project_name", context.projects());

    container.replaceChildren(
      h(
        "div",
        { class: "grid" },
        h("label", {}, h("span", { class: "field-label", text: "Customer" }),
          select("customer", [[ANY, "every customer"], [NONE, "no customer"], ...customers.map((c) => [c, c])], (v) => { filters.customer = v; render(); })),
        h("label", {}, h("span", { class: "field-label", text: "Project" }),
          select("project", [[ANY, "every project"], [NONE, "no project"], ...projects.map((p) => [p, p])], (v) => { filters.project = v; render(); })),
        h("label", {}, h("span", { class: "field-label", text: "Period" }),
          select("period", PERIODS, (v) => { filters.period = v; render(); })),
        h("label", {}, h("span", { class: "field-label", text: "Show" }),
          select("show", SHOWS, (v) => { filters.show = v; render(); })),
      ),
      h("p", { class: "obs-summary" },
        h("strong", { text: `${entries.length} ${entries.length === 1 ? "call" : "calls"}` }),
        ` · ${usd(spent) || "$0"} · ${errors} ${errors === 1 ? "error" : "errors"}`),
      h("div", { class: "grid obs-tables" },
        h("div", {}, h("h3", { text: "By customer" }), table(totalColumns("customer"), totals(entries, "customer_id"))),
        h("div", {}, h("h3", { text: "By project" }), table(totalColumns("project"), totals(entries, "project_name"))),
      ),
      h("h3", { text: "Calls, newest first" }),
      table(
        [
          { label: "time", value: (e) => new Date(e.ts).toLocaleTimeString() },
          { label: "tab", value: (e) => e.label || e.endpoint },
          { label: "customer", value: (e) => e.customer_id || "" },
          { label: "project", value: (e) => e.project_name || "" },
          { label: "HTTP", value: (e) => h("span", { class: failed(e) ? "warn" : "ok", text: e.error ? `${e.status} ${e.error}` : e.status }) },
          { label: "model", value: (e) => [e.engine, e.model].filter(Boolean).join(" · ") + (e.fallback ? " (fallback)" : "") + (e.cache_hit ? " (cache)" : "") },
          { label: "spend", value: (e) => (e.usd_total ?? e.usd_cost) === null || (e.usd_total ?? e.usd_cost) === undefined ? "" : usd(e.usd_total ?? e.usd_cost), class: "num" },
        ],
        entries.slice().reverse().slice(0, 100),
        { empty: "No calls match. Send something on any tab: every call is recorded with the customer and project it was made for." },
      ),
      h("p", { class: "note" },
        "This is the page's own record, kept in this browser, of calls this page made. The gateway's cost sink holds every call; on a local gateway, this filters it the same way:"),
      h("pre", { class: "cmd", text: jqLine() }),
      h("div", { class: "actions" },
        h("button", { type: "button", text: "Refresh", onclick: render }),
        h("button", {
          type: "button",
          class: "secondary",
          text: "Clear the page's record",
          onclick: () => { ledger.clear(); render(); },
        }),
      ),
    );
  }

  current = () => {
    if (container.querySelector(".obs-summary")) render();
  };
  render();
}

// One listener for the page's life; it re-renders whichever observability
// screen is showing, and nothing when another tab is.
let current = null;
ledger.onRecord(() => current && current());
