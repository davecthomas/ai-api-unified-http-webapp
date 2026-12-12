// Model suggestions for the model fields, read from the gateway's own catalog.
//
// The list comes from GET /v1/models for the engine the form names, so a
// model the library adds shows up here the day the gateway pins that library,
// with no edit to this page. Retired models are left out, since the gateway
// refuses them; deprecated ones are offered and marked, because they still run
// until their shutdown date.

import * as connection from "./connection.js";

const cache = new Map(); // `${base}|${engine}` -> Promise<[{model, label}]>

export function models(engine) {
  const name = String(engine || "").trim();
  if (!name || name === "auto") return Promise.resolve([]);
  const key = `${connection.base()}|${name}`;
  if (!cache.has(key)) {
    const promise = fetch(
      `${connection.base()}/v1/models?engine=${encodeURIComponent(name)}`,
      { headers: { authorization: `Bearer ${connection.apiKey()}` } },
    )
      .then((r) => (r.ok ? r.json() : { catalog: [], models: [] }))
      .then((body) => {
        const seen = new Map();
        for (const entry of body.catalog || []) {
          if (entry.status === "retired") continue;
          const rates = entry.pricing && entry.pricing.token_rates;
          const price = rates
            ? ` · $${rates.input_per_1m}/$${rates.output_per_1m} per 1M`
            : "";
          const flag = entry.status === "deprecated"
            ? ` · deprecated${entry.sunset_date ? ` until ${entry.sunset_date}` : ""}`
            : "";
          seen.set(entry.model, `${entry.provider}${price}${flag}`);
        }
        // A model the provider lists but the registry does not is still
        // callable; it just has no price, so cost reads null.
        for (const model of body.models || []) {
          if (!seen.has(model)) seen.set(model, "uncatalogued · no price");
        }
        return [...seen].map(([model, label]) => ({ model, label }));
      })
      .catch(() => []);
    cache.set(key, promise);
  }
  return cache.get(key);
}

export function forget() {
  cache.clear();
}
