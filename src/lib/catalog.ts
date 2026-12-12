// Model suggestions for model fields, from the gateway's own catalog.
//
// GET /v1/models for the engine the form names, so a model the library adds
// shows up the day the gateway pins that library. Retired models are left
// out, since the gateway refuses them; deprecated ones are offered and
// marked, because they still run until their shutdown date.

import { connection } from "@/stores/connection";
import type { Suggestion } from "@/endpoints/types";

interface CatalogEntry {
  model: string;
  provider: string;
  status?: string;
  sunset_date?: string;
  pricing?: { token_rates?: { input_per_1m: string; output_per_1m: string } };
}

export async function fetchModels(base: string, engine: string): Promise<Suggestion[]> {
  const name = engine.trim();
  if (!name || name === "auto") return [];
  const response = await fetch(`${base}/v1/models?engine=${encodeURIComponent(name)}`, {
    headers: { authorization: `Bearer ${connection.apiKey()}` },
  });
  if (!response.ok) return [];
  const body = (await response.json()) as { catalog?: CatalogEntry[]; models?: string[] };
  const seen = new Map<string, string>();
  for (const entry of body.catalog || []) {
    if (entry.status === "retired") continue;
    const rates = entry.pricing?.token_rates;
    const price = rates ? ` · $${rates.input_per_1m}/$${rates.output_per_1m} per 1M` : "";
    const flag = entry.status === "deprecated" ? ` · deprecated${entry.sunset_date ? ` until ${entry.sunset_date}` : ""}` : "";
    seen.set(entry.model, `${entry.provider}${price}${flag}`);
  }
  // A model the provider lists but the registry does not is still callable;
  // it has no price, so its cost reads null.
  for (const model of body.models || []) if (!seen.has(model)) seen.set(model, "uncatalogued · no price");
  return [...seen].map(([value, label]) => ({ value, label }));
}
