// Model suggestions for model fields, from the gateway's own catalog.
//
// GET /v1/models for the engine the form names, so a model the library adds
// shows up the day the gateway pins that library. Retired models are left
// out, since the gateway refuses them; deprecated ones are offered and
// marked, because they still run until their shutdown date.

import { connection } from "@/stores/connection";
import type { Choice } from "@/endpoints/types";
import { modelChoices, type CatalogEntry } from "@/lib/choices";

export async function fetchModels(base: string, engine: string): Promise<Choice[]> {
  const name = engine.trim();
  if (!name || name === "auto") return [];
  const response = await fetch(`${base}/v1/models?engine=${encodeURIComponent(name)}`, {
    headers: { authorization: `Bearer ${connection.apiKey()}` },
  });
  if (!response.ok) return [];
  return modelChoices((await response.json()) as { catalog?: CatalogEntry[]; models?: string[] });
}
