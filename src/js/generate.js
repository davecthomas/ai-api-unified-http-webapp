// "Generate a sample": a completions call that writes a fresh input for the
// tab, so trying the images tab does not mean thinking up a prompt first.
// The sample console has the same button on its completions, structured,
// image, video, and voice screens. It is an ordinary gateway call, tagged and
// priced like any other, on the cheapest Claude model with thinking off.

import * as http from "./http.js";
import * as form from "./form.js";
import * as pane from "./response.js";
import { parseJson } from "./dom.js";

const ENDPOINT = { id: "completions", label: "POST /v1/completions (generate)", tags: true, profile: true };

export async function generate(spec, button) {
  button.disabled = true;
  const body = http.withTags(ENDPOINT, {
    engine: "claude",
    model: "claude-haiku-5-5",
    thinking: "off",
    max_response_tokens: 300,
    system_prompt:
      "You write one sample input for testing an AI API. Reply with the input itself: no quotes, no preamble, no label.",
    prompt: `${spec.ask} Make it different from the usual first example. Seed: ${Math.random().toString(36).slice(2, 8)}.`,
  });
  const started = performance.now();
  try {
    const response = await http.send(ENDPOINT, { method: "POST", path: "/v1/completions", body });
    const parsed = parseJson(await response.text());
    http.record(ENDPOINT, { path: "/v1/completions", status: response.status, body: parsed, ms: Math.round(performance.now() - started), tags: body.tags || null });
    if (!response.ok || !parsed || !parsed.text) {
      pane.write("warn", `generate failed: HTTP ${response.status}`, JSON.stringify(parsed, null, 2));
      return;
    }
    form.setValue(spec.field, parsed.text.trim());
    pane.write("muted", `generated a sample ${spec.field} for ${parsed.usd_cost ? `$${parsed.usd_cost}` : "nothing"} — edit it or send it`, "");
  } catch (error) {
    pane.write("err", "generate failed", String(error));
  } finally {
    button.disabled = false;
  }
}
