// Voice helpers shared by the speech, transcription, and speech-to-speech
// screens: the voice catalogue, a microphone recorder, and one transcription
// call.

import * as connection from "./connection.js";
import * as http from "./http.js";
import { parseJson } from "./dom.js";

const VOICES = { id: "voices", label: "GET /v1/voices", profile: true };
const TRANSCRIBE = { id: "transcriptions", label: "POST /v1/transcriptions", tags: true, profile: true };

let catalogue = null; // Promise of the /v1/voices body, per base URL
let catalogueBase = null;

export function voices() {
  if (!catalogue || catalogueBase !== connection.base()) {
    catalogueBase = connection.base();
    catalogue = http.send(VOICES, { method: "GET", path: "/v1/voices" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return catalogue;
}

export async function voiceSuggestions() {
  const body = await voices();
  if (!body) return [];
  return body.voices.map((v) => ({
    value: v.voice_id,
    label: [v.voice_name, v.locale, v.gender, v.voice_id === body.default_voice_id ? "default" : ""].filter(Boolean).join(" · "),
  }));
}

export async function formatSuggestions() {
  const body = await voices();
  if (!body) return [];
  return body.audio_formats.map((f) => ({
    value: f.key,
    label: `${f.description}${f.key === body.default_audio_format ? " · default" : ""}`,
  }));
}

export function blobToBase64(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.readAsDataURL(blob);
  });
}

// One POST /v1/transcriptions. Returns { ok, status, body, ms }.
export async function transcribe(blob, { mime, language, engines } = {}) {
  const body = http.withTags(TRANSCRIBE, {
    audio_base64: await blobToBase64(blob),
    mime_type: mime || blob.type || "audio/webm",
  });
  if (language) body.language = language;
  if (engines && engines.length) body.engines = engines;
  const started = performance.now();
  const response = await http.send(TRANSCRIBE, { method: "POST", path: "/v1/transcriptions", body });
  const text = await response.text();
  const parsed = parseJson(text);
  const ms = Math.round(performance.now() - started);
  http.record(TRANSCRIBE, { path: "/v1/transcriptions", status: response.status, body: parsed, ms, tags: body.tags || null });
  return { ok: response.ok, status: response.status, body: parsed ?? text, ms, sent: body };
}

// A microphone recording, as the browser encodes it: audio/webm;codecs=opus
// in Chrome and Firefox, audio/mp4 in Safari. The gateway takes either as is.
export class Recorder {
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.started = performance.now();
    this.recorder.start();
  }

  stop() {
    return new Promise((resolve) => {
      this.recorder.onstop = () => {
        this.stream.getTracks().forEach((t) => t.stop());
        const mime = this.recorder.mimeType || "audio/webm";
        resolve({ blob: new Blob(this.chunks, { type: mime }), mime, seconds: (performance.now() - this.started) / 1000 });
      };
      this.recorder.stop();
    });
  }
}

// How much of the original came back, word for word, by longest common
// subsequence: robust to a dropped or added word, blind to punctuation.
export function wordMatch(original, heard) {
  const words = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);
  const a = words(original);
  const b = words(heard);
  if (!a.length) return 0;
  const row = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = 0;
    for (let j = 1; j <= b.length; j += 1) {
      const saved = row[j];
      row[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(row[j], row[j - 1]);
      prev = saved;
    }
  }
  return row[b.length] / a.length;
}
