// "Generate a sample": a completions call that writes a fresh input for a
// tab. Trying the images tab then does not mean thinking up a prompt first. It
// is an ordinary gateway call, tagged and priced like any other, on the
// cheapest Claude model with thinking off.

import { toast } from "sonner";
import type { Body, GenerateSpec } from "@/endpoints/types";
import { record, send, withTags } from "@/lib/http";
import { parseJson, usd } from "@/lib/format";
import { useForms } from "@/stores/forms";

const ENDPOINT = { id: "completions", label: "POST /v1/completions (generate)", tags: true, profile: true } as const;

export async function generate(endpointId: string, spec: GenerateSpec): Promise<void> {
  const body: Body = withTags(ENDPOINT, {
    engine: "claude",
    model: "claude-haiku-5-5",
    thinking: "off",
    max_response_tokens: 300,
    system_prompt: "You write one sample input for testing an AI API. Reply with the input itself: no quotes, no preamble, no label.",
    prompt: `${spec.ask} Make it different from the usual first example. Seed: ${Math.random().toString(36).slice(2, 8)}.`,
  } as Body);
  const started = performance.now();
  const response = await send(ENDPOINT, { method: "POST", path: "/v1/completions", body });
  const parsed = parseJson<{ text?: string; usd_cost?: string }>(await response.text());
  record(ENDPOINT, {
    path: "/v1/completions",
    status: response.status,
    body: parsed,
    ms: Math.round(performance.now() - started),
    tags: (body.tags as Record<string, string>) || null,
  });
  if (!response.ok || !parsed?.text) {
    toast.error(`Could not generate a sample (HTTP ${response.status})`);
    return;
  }
  useForms.getState().setValue(endpointId, spec.field, parsed.text.trim());
  toast.success(`Wrote a sample ${spec.field}`, { description: `${usd(parsed.usd_cost) || "$0"} on claude-haiku-5-5` });
}
