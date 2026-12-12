// Voice helpers shared by the speech, transcription, and speech-to-speech
// screens: the voice catalogue, one transcription call, and a word-level
// comparison for round trips. Recording lives in useRecorder.

import { connection } from "@/stores/connection";
import { record, send, withTags } from "@/lib/http";
import { parseJson } from "@/lib/format";
import type { Body, Suggestion } from "@/endpoints/types";

const VOICES = { id: "voices", label: "GET /v1/voices", profile: true } as const;
const TRANSCRIBE = { id: "transcriptions", label: "POST /v1/transcriptions", tags: true, profile: true } as const;

interface VoiceCatalogue {
  default_voice_id?: string;
  default_audio_format?: string;
  voices: { voice_id: string; voice_name?: string; locale?: string; gender?: string }[];
  audio_formats: { key: string; description: string }[];
}

// One request per base URL, shared by every field that asks.
let catalogue: Promise<VoiceCatalogue | null> | null = null;
let catalogueBase: string | null = null;

export function voices(): Promise<VoiceCatalogue | null> {
  if (!catalogue || catalogueBase !== connection.base()) {
    catalogueBase = connection.base();
    catalogue = send(VOICES, { method: "GET", path: "/v1/voices" })
      .then((r) => (r.ok ? (r.json() as Promise<VoiceCatalogue>) : null))
      .catch(() => null);
  }
  return catalogue;
}

export async function voiceSuggestions(): Promise<Suggestion[]> {
  const body = await voices();
  if (!body) return [];
  return body.voices.map((v) => ({
    value: v.voice_id,
    label: [v.voice_name, v.locale, v.gender, v.voice_id === body.default_voice_id ? "default" : ""].filter(Boolean).join(" · "),
  }));
}

export async function formatSuggestions(): Promise<Suggestion[]> {
  const body = await voices();
  if (!body) return [];
  return body.audio_formats.map((f) => ({
    value: f.key,
    label: `${f.description}${f.key === body.default_audio_format ? " · default" : ""}`,
  }));
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.readAsDataURL(blob);
  });
}

export interface Transcribed {
  ok: boolean;
  status: number;
  body: Body | string | null;
  ms: number;
  sent: Body;
}

/** One POST /v1/transcriptions, recorded in the ledger. */
export async function transcribe(
  blob: Blob,
  { mime, language, engines }: { mime?: string; language?: string; engines?: string[] } = {},
): Promise<Transcribed> {
  const body: Body = withTags(TRANSCRIBE, {
    audio_base64: await blobToBase64(blob),
    mime_type: mime || blob.type || "audio/webm",
  } as Body);
  if (language) body.language = language;
  if (engines?.length) body.engines = engines;
  const started = performance.now();
  const response = await send(TRANSCRIBE, { method: "POST", path: "/v1/transcriptions", body });
  const text = await response.text();
  const parsed = parseJson<Body>(text);
  const ms = Math.round(performance.now() - started);
  record(TRANSCRIBE, {
    path: "/v1/transcriptions",
    status: response.status,
    body: parsed,
    ms,
    tags: (body.tags as Record<string, string>) || null,
  });
  return { ok: response.ok, status: response.status, body: parsed ?? text, ms, sent: body };
}

// How much of the original came back, word for word, by longest common
// subsequence: robust to a dropped or added word, blind to punctuation.
export function wordMatch(original: string, heard: string): number {
  const words = (s: string) =>
    String(s)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s']/gu, " ")
      .split(/\s+/)
      .filter(Boolean);
  const a = words(original);
  const b = words(heard);
  if (!a.length) return 0;
  const row: number[] = Array.from({ length: b.length + 1 }, () => 0);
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
