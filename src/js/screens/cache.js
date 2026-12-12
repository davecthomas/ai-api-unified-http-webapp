// GET /v1/admin/cache drawn as tables: the counters per operation, then the
// live entries. Metadata only: the gateway never returns a prompt or an
// answer from here. Both describe the worker that answered.

import { h, table, usd } from "../dom.js";
import * as pane from "../response.js";

const ago = (iso) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 90 ? `${Math.round(s)} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : `${(s / 3600).toFixed(1)} h ago`;
};
const left = (s) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

export function cacheTables(body) {
  if (!body || !body.stats) return;
  const st = body.stats;
  const ops = Object.entries(st.by_operation || {});
  const rate = (hits, misses) => (hits + misses ? `${Math.round((hits / (hits + misses)) * 100)}%` : "");
  pane.extra(
    h("h3", { text: `${st.enabled ? "On" : "Off"} · ${st.store} · ${st.entries} entries · ${st.hits} hits, ${st.misses} misses · saved ${usd(st.usd_saved) || "$0"}` }),
    table([
      { label: "operation", value: (r) => r[0] },
      { label: "hits", value: (r) => r[1].hits, class: "num" },
      { label: "misses", value: (r) => r[1].misses, class: "num" },
      { label: "hit rate", value: (r) => rate(r[1].hits, r[1].misses), class: "num" },
      { label: "saved", value: (r) => usd(r[1].usd_saved) || "$0", class: "num" },
    ], ops, { empty: "No operation has used the cache yet." }),
    h("h3", { text: `Live entries (${body.entries.length}${body.entries.length < st.entries ? ` of ${st.entries}` : ""})` }),
    table([
      { label: "operation", value: (e) => e.operation },
      { label: "engine · model", value: (e) => [e.engine, e.model].filter(Boolean).join(" · ") },
      { label: "stored", value: (e) => ago(e.created_at) },
      { label: "expires in", value: (e) => left(e.expires_in_seconds), class: "num" },
      { label: "a hit saves", value: (e) => usd(e.usd) || "$0", class: "num" },
      { label: "size", value: (e) => `${(e.bytes / 1024).toFixed(1)} KB`, class: "num" },
    ], body.entries, { empty: "The cache is empty." }),
    h("p", {
      class: "note",
      text:
        "Keys are hashes; no prompt or answer is ever shown. The cache is in memory per worker, so " +
        "a request can miss on one worker after hitting on another. Streaming is never cached.",
    }),
  );
}
