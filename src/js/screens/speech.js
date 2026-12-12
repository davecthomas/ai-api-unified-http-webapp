// Speech extras: the round trip after a synthesis, and the speech-to-speech
// capabilities drawn as a voice table.

import { h, table } from "../dom.js";
import * as pane from "../response.js";
import * as voice from "../voice.js";

// Synthesize, then transcribe the clip back and compare: the sample console's
// speech-to-text round trip. Two engines, two providers' worth of error, and
// one number for how much survived.
export function offerRoundTrip(payload, { blob, values }) {
  if (!blob) return;
  const original = values.text || "";
  const button = h("button", { type: "button", text: "Transcribe it back" });
  const result = h("div");
  button.onclick = async () => {
    button.disabled = true;
    result.replaceChildren(h("p", { class: "note", text: "POST /v1/transcriptions …" }));
    try {
      const mime = (payload.artifact && payload.artifact.mime_type) || blob.type || "audio/mpeg";
      const heard = await voice.transcribe(blob, { mime });
      if (!heard.ok) {
        result.replaceChildren(h("p", { class: "warn", text: `HTTP ${heard.status}: ${JSON.stringify(heard.body)}` }));
        return;
      }
      const score = voice.wordMatch(original, heard.body.text);
      result.replaceChildren(
        table([
          { label: "", value: (r) => h("strong", { text: r.k }) },
          { label: "text", value: (r) => r.v },
        ], [
          { k: "sent", v: original },
          { k: "heard", v: heard.body.text },
        ]),
        h("p", {}, h("strong", { text: `${Math.round(score * 100)}% of the words came back` }),
          ` — spoken by ${payload.engine || "the voice engine"}${payload.voice_id ? ` (${payload.voice_id})` : ""}, heard by ${heard.body.engine}${heard.body.model ? ` · ${heard.body.model}` : ""} in ${heard.ms} ms.`),
      );
    } catch (error) {
      result.replaceChildren(h("p", { class: "warn", text: String(error) }));
    } finally {
      button.disabled = false;
    }
  };
  pane.extra(
    h("p", { class: "note", text: "Round trip: send the clip to POST /v1/transcriptions and compare what comes back with what was sent." }),
    h("div", { class: "actions" }, button),
    result,
  );
}

export function speechCapabilities(body) {
  if (!body || !body.voices) return;
  const features = Object.entries(body)
    .filter(([k, v]) => typeof v === "boolean")
    .map(([k, v]) => `${k.replace(/^supports_/, "")} ${v ? "yes" : "no"}`);
  pane.extra(
    h("h3", { text: `${body.engine} · ${body.model} — ${body.voices.length} voices` }),
    h("p", { class: "note", text:
      `Input ${body.input_sample_rates.join("/")} Hz, output ${body.output_sample_rates.join("/")} Hz; ` +
      `context ${Number(body.context_window_length).toLocaleString()} tokens.` +
      (features.length ? ` ${features.join(", ")}.` : "") }),
    table([
      { label: "voice", value: (v) => v.voice_id },
      { label: "locale", value: (v) => v.locale },
      { label: "gender", value: (v) => v.gender || "" },
      { label: "languages", value: (v) => v.polyglot ? "every language" : (v.other_locales || []).join(", ") },
    ], body.voices),
  );
}
