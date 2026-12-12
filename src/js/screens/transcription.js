// POST /v1/transcriptions from the microphone or a file.
//
// The gateway tries openai, then google (or the order you give), and moves to
// the next engine when one rejects its key, is rate limited, out of quota, or
// down; `attempts` lists the ones that failed first. A recording goes as the
// browser made it. The body is JSON with the audio in base64, so it counts
// against the gateway's general request limit (1 MiB by default): a minute
// of speech from the microphone fits easily.

import { h, pretty, kb } from "../dom.js";
import * as form from "../form.js";
import * as pane from "../response.js";
import * as voice from "../voice.js";

const PREFIX = "tr";

export function transcription(container) {
  const fields = [
    { name: "language", type: "text", value: "", optional: true, hint: "e.g. en; omit to let the engine detect it" },
    { name: "engines", type: "lines", value: "", optional: true, hint: "one per line, in the order to try: openai, google" },
    { name: "file", label: "or a file", type: "file", accept: "audio/*", optional: true },
  ];
  const box = h("div");
  form.renderFields(box, fields, { prefix: PREFIX });

  const player = h("div", { class: "recording" });
  let clip = null; // { blob, mime, seconds }
  let recorder = null;

  const record = h("button", { type: "button", text: "Record from the microphone" });
  const send = h("button", { type: "button", class: "secondary", text: "Transcribe", disabled: true });
  let timer = null;

  function showClip() {
    player.replaceChildren();
    if (!clip) return;
    const url = URL.createObjectURL(clip.blob);
    player.append(
      h("audio", { src: url, controls: true }),
      h("small", { class: "note", text: ` ${clip.mime} · ${kb(clip.blob.size)}${clip.seconds ? ` · ${clip.seconds.toFixed(1)} s` : ""}` }),
    );
    send.disabled = false;
  }

  record.onclick = async () => {
    if (!recorder) {
      try {
        recorder = new voice.Recorder();
        await recorder.start();
      } catch (error) {
        recorder = null;
        pane.write("err", "The microphone is not available", `${error}\n\nAllow microphone access for this page, then try again.`);
        return;
      }
      const began = performance.now();
      record.textContent = "Stop recording (0 s)";
      timer = setInterval(() => {
        record.textContent = `Stop recording (${Math.round((performance.now() - began) / 1000)} s)`;
      }, 500);
      return;
    }
    clearInterval(timer);
    clip = await recorder.stop();
    recorder = null;
    record.textContent = "Record again";
    showClip();
  };

  box.querySelector(`#${PREFIX}_file`).addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    clip = { blob: file, mime: file.type || "audio/mpeg", seconds: null };
    showClip();
  });

  send.onclick = async () => {
    if (!clip) return;
    const values = form.readFields(fields, { prefix: PREFIX });
    send.disabled = true;
    pane.reset();
    pane.write("muted", `POST /v1/transcriptions … ${kb(clip.blob.size)} of ${clip.mime}`, "");
    try {
      const result = await voice.transcribe(clip.blob, { mime: clip.mime, language: values.language, engines: values.engines });
      pane.write(
        pane.cssClass(result.status),
        `POST /v1/transcriptions → HTTP ${result.status} (${result.ms} ms)`,
        pretty(result.body) + pane.explain(result.status, JSON.stringify(result.body)),
      );
      if (result.ok) {
        const b = result.body;
        pane.chips(b);
        pane.extra(
          h("p", { class: "heard", text: b.text || "(nothing heard)" }),
          h("p", { class: "note", text:
            `${b.engine}${b.model ? ` · ${b.model}` : ""}` +
            (b.audio_seconds ? ` · ${b.audio_seconds} s of audio` : "") +
            (b.audio_input_tokens ? ` · ${b.audio_input_tokens} audio tokens` : "") +
            (b.attempts && b.attempts.length ? ` · after ${b.attempts.length} failed attempt(s): ${b.attempts.map((a) => `${a.engine} (${a.reason || a.error})`).join(", ")}` : "") +
            ". A transcript is not priced in dollars; the gateway reports seconds or tokens where the provider does." }),
        );
      }
    } catch (error) {
      pane.write("err", "transcription failed", String(error));
    } finally {
      send.disabled = false;
    }
  };

  container.append(
    h("div", { class: "actions" }, record, send),
    player,
    box,
    h("p", {
      class: "note",
      text:
        "Record a few seconds, or pick a file, then transcribe. The gateway falls back across " +
        "engines on a rejected key, a rate limit, exhausted quota, or an outage, and lists the " +
        "attempts that failed first. A user token needs the speech capability.",
    }),
  );
}
