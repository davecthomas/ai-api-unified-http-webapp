// Model suggestions for model fields, from the gateway's own catalog.
//
// GET /v1/models for the engine the form names, so a model the library adds
// shows up the day the gateway pins that library. Retired models are left
// out, since the gateway refuses them; deprecated ones are offered and
// marked, because they still run until their shutdown date.

import { connection } from "@/stores/connection";
import type { Choice } from "@/endpoints/types";
import { modelChoices, type Catalog, type CatalogEntry } from "@/lib/choices";
import { json } from "@/lib/http";

export async function fetchModels(base: string, engine: string): Promise<Choice[]> {
  const name = engine.trim();
  if (!name || name === "auto") return [];
  const response = await fetch(`${base}/v1/models?engine=${encodeURIComponent(name)}`, {
    headers: { authorization: `Bearer ${connection.apiKey()}` },
  });
  return modelChoices(await json<{ catalog?: CatalogEntry[]; models?: string[] }>(response));
}

/**
 * GET /v1/catalog: every engine and model the gateway's library knows, for
 * every capability (gateway 3.1.0). It needs the API key, so it is read with
 * that even while a user token is held.
 */
export async function fetchCatalog(base: string): Promise<Catalog> {
  const response = await fetch(`${base}/v1/catalog`, { headers: { authorization: `Bearer ${connection.apiKey()}` } });
  return json<Catalog>(response);
}
