// Voice helpers shared by the speech, transcription, and speech-to-speech
// screens: the voice catalogue, one transcription call, and a word-level
// comparison for round trips. Recording lives in useRecorder.

import { useQuery } from "@tanstack/react-query";
import { connection, useConnection } from "@/stores/connection";
import { json, record, send, withTags, responseHeaders, type ResponseHeaders } from "@/lib/http";
import { errorDetail } from "@/lib/errors";
import { parseJson } from "@/lib/format";
import { utcDay } from "@/lib/pricing";
import type { Body } from "@/endpoints/types";
import type { VoiceCatalogue } from "@/lib/choices";
import { fetchArtifact } from "@/lib/media";

const VOICES = { id: "voices", label: "GET /v1/voices", profile: true } as const;
const TRANSCRIBE = { id: "transcriptions", label: "POST /v1/transcriptions", tags: true, profile: true } as const;

/** Which voice catalogue: an engine's, for one of its models and one language. "" is the deployment's default. */
export interface VoiceQuery {
  engine?: string;
  model?: string;
  locale?: string;
  /** Every page of the list, not only the first; a gateway before 3.9.0 sends just the one. */
  all?: boolean;
}

const voicesPath = (query: Record<string, string>) => {
  const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v));
  return `/v1/voices${params.size ? `?${params}` : ""}`;
};

// One request per base URL and query, shared by every field that asks. Each
// model reports its own voices and capabilities (gateway 1.46.0), and each
// engine its own models (3.6.0). Only an answer is kept: a failure is
// forgotten, so the next ask tries again.
const catalogues = new Map<string, Promise<VoiceCatalogue>>();

// A list this long is a gateway repeating itself, not one worth reading on.
const MAX_PAGES = 40;

async function readVoices(query: Record<string, string>, all: boolean): Promise<VoiceCatalogue> {
  const page = async (offset: number) =>
    json<VoiceCatalogue>(await send(VOICES, { method: "GET", path: voicesPath({ ...query, offset: offset ? String(offset) : "" }) }));
  const first = await page(0);
  if (!all) return first;
  const listed = [...first.voices];
  let next = first.next_offset;
  for (let n = 1; next && n < MAX_PAGES; n += 1) {
    const more = await page(next);
    listed.push(...more.voices);
    next = more.next_offset;
  }
  return { ...first, voices: listed };
}

export function voices({ engine = "", model = "", locale = "", all = Boolean(locale) }: VoiceQuery = {}): Promise<VoiceCatalogue> {
  const query = { engine, model, locale };
  // The models' prices come with it, and can change when the UTC day does.
  const key = `${connection.base()}|${utcDay()}|${voicesPath(query)}|${all}`;
  let catalogue = catalogues.get(key);
  if (!catalogue) {
    catalogue = readVoices(query, all);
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
export function previewVoice(voiceId: string, name: string, { engine = "", model = "" }: VoiceQuery = {}): Promise<string> {
  const key = `${connection.base()}|${engine}|${model}|${voiceId}`;
  let clip = samples.get(key);
  if (!clip) {
    clip = (async () => {
      const started = performance.now();
      const body: Body = withTags(SPEECH, {
        text: `Hi, I'm ${name}. This is how I sound when I read your text aloud.`,
        voice_id: voiceId,
        ...(engine ? { engine } : {}),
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
  headers: ResponseHeaders;
}

export interface TranscribeOptions {
  mime?: string;
  language?: string;
  engines?: string[];
  /** The model each engine transcribes with, by engine; one left out uses its default. */
  models?: Record<string, string>;
  /** The failures that move on to the next engine; leave out for the library's own list. */
  fallbackReasons?: string[];
}

/** One POST /v1/transcriptions, recorded in the ledger. */
export async function transcribe(
  blob: Blob,
  { mime, language, engines, models, fallbackReasons }: TranscribeOptions = {},
): Promise<Transcribed> {
  const body: Body = withTags(TRANSCRIBE, {
    audio_base64: await blobToBase64(blob),
    mime_type: mime || blob.type || "audio/webm",
  } as Body);
  if (language) body.language = language;
  if (engines?.length) body.engines = engines;
  if (models && Object.keys(models).length) body.models = models;
  if (fallbackReasons) body.fallback_reasons = fallbackReasons;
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
  return { ok: response.ok, status: response.status, body: parsed ?? text, ms, sent: body, headers: responseHeaders(response) };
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
