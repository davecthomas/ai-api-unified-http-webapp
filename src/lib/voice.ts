// Voice helpers shared by the speech, transcription, and speech-to-speech
// screens: the voice catalogue, one transcription call, and a word-level
// comparison for round trips. Recording lives in useRecorder.

import { useQuery } from "@tanstack/react-query";
import { connection, useConnection } from "@/stores/connection";
import { json, record, send, withTags } from "@/lib/http";
import { errorDetail } from "@/lib/errors";
import { parseJson } from "@/lib/format";
import type { Body } from "@/endpoints/types";
import type { VoiceCatalogue } from "@/lib/choices";
import { fetchArtifact } from "@/lib/media";

const VOICES = { id: "voices", label: "GET /v1/voices", profile: true } as const;
const TRANSCRIBE = { id: "transcriptions", label: "POST /v1/transcriptions", tags: true, profile: true } as const;

// One request per base URL and speech model, shared by every field that asks.
// Each model reports its own voices and capabilities (gateway 1.46.0). Only
// an answer is kept: a failure is forgotten, so the next ask tries again.
const catalogues = new Map<string, Promise<VoiceCatalogue>>();

export function voices(model = ""): Promise<VoiceCatalogue> {
  const key = `${connection.base()}|${model}`;
  let catalogue = catalogues.get(key);
  if (!catalogue) {
    const path = "/v1/voices" + (model ? `?model=${encodeURIComponent(model)}` : "");
    catalogue = send(VOICES, { method: "GET", path }).then((r) => json<VoiceCatalogue>(r));
    catalogue.catch(() => catalogues.delete(key));
    catalogues.set(key, catalogue);
  }
  return catalogue;
}

export interface TranscriptionEngines {
  engines: string[];
  /** The engines this caller has keys for; older gateways leave it out. */
  available?: string[];
}

/** GET /v1/transcriptions/engines, read once per base URL for the transcription screen and any picker. */
export function useTranscriptionEngines(enabled = true) {
  const base = useConnection((s) => s.baseUrl.trim().replace(/\/$/, ""));
  return useQuery({
    queryKey: ["transcription-engines", base],
    queryFn: async () => json<TranscriptionEngines>(await send({ method: "GET", profile: true }, { path: "/v1/transcriptions/engines" })),
    enabled,
    staleTime: 5 * 60_000,
  });
}

const SPEECH = { id: "speech", label: "POST /v1/speech", tags: true, profile: true } as const;
const samples = new Map<string, Promise<string>>();

/**
 * A short clip of one voice introducing itself, as an object URL. Each voice
 * is synthesised once per gateway and kept for the session. Its call is
 * recorded like any other, so its cost shows in Observability.
 */
export function previewVoice(voiceId: string, name: string, model = ""): Promise<string> {
  const key = `${connection.base()}|${model}|${voiceId}`;
  let clip = samples.get(key);
  if (!clip) {
    clip = (async () => {
      const started = performance.now();
      const body: Body = withTags(SPEECH, {
        text: `Hi, I'm ${name}. This is how I sound when I read your text aloud.`,
        voice_id: voiceId,
        audio_format: "mp3_24000",
        ...(model ? { model } : {}),
      });
      const response = await send(SPEECH, { path: "/v1/speech", body });
      const payload = parseJson<Body>(await response.text());
      record(SPEECH, {
        path: "/v1/speech",
        status: response.status,
        body: payload,
        ms: Math.round(performance.now() - started),
        tags: (body.tags as Record<string, string>) || null,
      });
      if (!response.ok || !payload) throw new Error(errorDetail(payload) || `HTTP ${response.status}`);
      const ref = payload.artifact as { url_path: string };
      const { bytes } = await fetchArtifact(connection.base() + ref.url_path);
      return URL.createObjectURL(bytes);
    })();
    clip.catch(() => samples.delete(key));
    samples.set(key, clip);
  }
  return clip;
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
// subsequence. It tolerates a dropped or added word and ignores punctuation.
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
