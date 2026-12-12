// Every call this page makes, kept in the browser.
//
// The gateway writes cost events to its own sink, which a browser cannot
// read, and its rollups group by user, team, project, key and model, never by
// a tag. So the page keeps its own record of each call, with the tags it sent
// and the cost the response reported, and the observability tab filters and
// totals that record by customer and project. It is the page's view, not the
// gateway's: a call made elsewhere is not in it.

import { store, save } from "./dom.js";

const KEY = "ledger";
const LIMIT = 2000;
const SESSION = Date.now();

let entries = store(KEY, []);

export function all() {
  return entries;
}

export function session() {
  return SESSION;
}

export function clear() {
  entries = [];
  save(KEY, entries);
  listeners.forEach((fn) => fn());
}

const listeners = new Set();
export function onRecord(fn) {
  listeners.add(fn);
}

function tokensOf(body) {
  const usage = body && body.usage;
  if (!usage) return null;
  if (usage.total_tokens) return usage.total_tokens;
  const sum = (usage.input_tokens || 0) + (usage.output_tokens || 0);
  return sum || null;
}

// Pull what the record needs out of whatever the route returned. Routes name
// these fields the same way where they have them, so one reader serves all.
export function summarize(body) {
  if (!body || typeof body !== "object") return {};
  const outcome = body.ai_api_unified || {}; // OpenAI-compatible routes
  return {
    engine: body.engine || outcome.engine || null,
    model: outcome.model || body.model || null,
    usd_cost: body.usd_cost ?? outcome.usd_cost ?? null,
    usd_total: body.usd_total ?? outcome.usd_total ?? null,
    usd_saved: body.usd_saved ?? null,
    tokens: tokensOf(body),
    cache_hit: body.cache_hit === true,
    fallback: body.served_by_fallback === true || outcome.served_by_fallback === true,
    // OpenAI-compatible routes answer errors in OpenAI's shape, an object.
    error: (body.error && typeof body.error === "object" ? body.error.code || body.error.type || "error" : body.error) ||
      (body.detail && body.detail.error) || null,
  };
}

export function record(entry) {
  entries.push({ ts: Date.now(), session: SESSION, ...entry });
  if (entries.length > LIMIT) entries = entries.slice(-LIMIT);
  save(KEY, entries);
  listeners.forEach((fn) => fn());
}
