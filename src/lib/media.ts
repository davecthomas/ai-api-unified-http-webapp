// Generated images, video, and speech: the response holds references, and
// each referenced artifact is then fetched with its own progress bar.
//
// Progress means two things measured two ways, hence two bars. While a video
// generates there are no bytes, so the service publishes a figure and says
// whether it measured it. While an artifact downloads, Content-Length plus the
// bytes read is the whole answer.

import { noteRecents } from "@/stores/recents";
import { connection } from "@/stores/connection";
import { pane } from "@/stores/response";
import { events, send } from "@/lib/http";
import { errorDetail, HttpError } from "@/lib/errors";
import { kb, pretty } from "@/lib/format";
import type { Body, EndpointSpec, Values } from "@/endpoints/types";

export interface Fetched {
  bytes: Blob;
  received: number;
  total: number;
  status: number;
  contentRange: string | null;
  mime: string;
}

// The same credential that made an artifact fetches it, because a user
// token's artifacts are stored under that user.
export async function fetchArtifact(
  url: string,
  { onProgress, range, signal }: { onProgress?: (received: number, total: number) => void; range?: string; signal?: AbortSignal } = {},
): Promise<Fetched> {
  const headers: Record<string, string> = { authorization: `Bearer ${connection.bearer()}` };
  if (range) headers.range = range;
  const response = await fetch(url, { headers, signal });
  if (!response.ok) throw await HttpError.from(response);
  if (!response.body) throw new Error(`HTTP ${response.status} with no body`);
  const total = Number(response.headers.get("content-length")) || 0;
  const reader = response.body.getReader();
  const parts: BlobPart[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    onProgress?.(received, total);
  }
  const mime = response.headers.get("content-type") || "application/octet-stream";
  return {
    bytes: new Blob(parts, { type: mime }),
    received,
    total,
    status: response.status,
    contentRange: response.headers.get("content-range"),
    mime,
  };
}

export function trackTransfer(label: string) {
  return (received: number, total: number) =>
    pane.phase("transfer", {
      percent: total ? (received / total) * 100 : 0,
      detail: total ? `${label}${kb(received)} of ${kb(total)}` : `${label}${kb(received)}`,
    });
}

export interface ArtifactRef {
  artifact_id: string;
  url_path: string;
  width?: number | null;
  height?: number | null;
  duration_seconds?: number | null;
  fps?: number | null;
  has_audio?: boolean | null;
}

/** What an artifact is, for its caption: the facts the engine gave, and its size. */
export function artifactLine(ref: ArtifactRef, received: number): string {
  return [
    `${ref.artifact_id.slice(0, 8)}…`,
    ref.width && ref.height ? `${ref.width}×${ref.height}` : "",
    ref.duration_seconds ? `${Number(ref.duration_seconds.toFixed(1))} s` : "",
    ref.fps ? `${Math.round(ref.fps)} fps` : "",
    ref.has_audio === true ? "with sound" : ref.has_audio === false ? "silent" : "",
    kb(received),
  ]
    .filter(Boolean)
    .join(" · ");
}

export async function renderImages(payload: Body, { started }: { started: number }) {
  const refs = (payload.artifacts as ArtifactRef[]) || [];
  pane.write("pending", `generated ${refs.length} image(s), downloading…`, pretty(payload));
  for (const [index, ref] of refs.entries()) {
    const label = refs.length > 1 ? `image ${index + 1}/${refs.length}: ` : "";
    const result = await fetchArtifact(connection.base() + ref.url_path, { onProgress: trackTransfer(label) });
    pane.preview(result.bytes, result.mime, artifactLine(ref, result.received));
  }
  pane.write("ok", `${refs.length} image(s) generated and downloaded in ${Math.round(performance.now() - started)} ms`, pretty(payload));
}

export async function renderSpeech(payload: Body, { started }: { started: number }) {
  const ref = payload.artifact as ArtifactRef;
  pane.write("pending", "synthesized, downloading…", pretty(payload));
  const result = await fetchArtifact(connection.base() + ref.url_path, { onProgress: trackTransfer("") });
  const seconds = payload.duration_seconds as number | undefined;
  const speakers = payload.speaker_voices as Record<string, string> | undefined;
  pane.preview(
    result.bytes,
    result.mime,
    [
      speakers
        ? Object.entries(speakers)
            .map(([speaker, voice]) => `${speaker}: ${voice}`)
            .join(", ")
        : (payload.voice_id as string) || "default voice",
      payload.model as string | undefined,
      kb(result.received),
      seconds ? `${seconds.toFixed(1)}s` : "",
    ]
      .filter(Boolean)
      .join(" · "),
  );
  pane.write("ok", `speech ready in ${Math.round(performance.now() - started)} ms`, pretty(payload));
  return { blob: result.bytes, mime: result.mime };
}

// Follow a job's published progress, then download what it produced. The
// estimated flag decides how the bar is drawn: a figure derived from elapsed
// time must not look like one derived from bytes.
export async function followVideo(
  job: Body,
  { endpoint, started, values = {} }: { endpoint: EndpointSpec; started: number; values?: Values },
) {
  const id = String(job.job_id);
  pane.phase("generate", { percent: 0, detail: "queued" });
  pane.write("pending", `job ${id} queued…`, pretty(job));
  const stream = await send(endpoint, { method: "GET", path: `/v1/videos/${id}/events` });
  let failure: string | null = null;
  for await (const { event, data } of events(stream)) {
    const d = (data || {}) as Record<string, unknown>;
    if (event === "progress") {
      pane.phase("generate", {
        percent: Number(d.percent) || 0,
        detail: `${d.status} ${Math.round(Number(d.percent) || 0)}%`,
        estimated: d.estimated === true,
      });
    } else if (event === "done") {
      break;
    } else if (event === "error") {
      failure = errorDetail(d) || "generation failed";
      break;
    }
  }
  if (failure) {
    pane.write("err", `job ${id} failed`, failure);
    return;
  }
  pane.phase("generate", { percent: 100, detail: "complete 100%" });
  const status = (await (await send(endpoint, { method: "GET", path: `/v1/videos/${id}` })).json()) as Body;
  noteRecents("videos", status, values);
  for (const ref of (status.artifacts as ArtifactRef[]) || []) {
    const result = await fetchArtifact(connection.base() + ref.url_path, { onProgress: trackTransfer("") });
    pane.preview(result.bytes, result.mime, artifactLine(ref, result.received));
  }
  pane.write("ok", `video ready and downloaded in ${Math.round(performance.now() - started)} ms`, pretty(status));
  pane.chips(status);
}

// Fetch one artifact by id, optionally proving that a dropped transfer
// resumes rather than starting over.
export async function renderDirectFetch({ values, started }: { values: Values; started: number }) {
  const url = `${connection.base()}/v1/artifacts/${encodeURIComponent(String(values.artifact_id ?? ""))}/content`;
  if (!values.simulate_a_dropped_transfer) {
    const result = await fetchArtifact(url, { onProgress: trackTransfer("") });
    pane.preview(result.bytes, result.mime, kb(result.received));
    pane.write(
      "ok",
      `downloaded ${kb(result.received)} in ${Math.round(performance.now() - started)} ms`,
      `HTTP ${result.status} · ${result.mime}`,
    );
    return;
  }
  // Abort partway, then ask for the rest. The halves are rejoined and the
  // total compared: a resumed transfer that quietly loses bytes would
  // otherwise look like a success.
  const controller = new AbortController();
  const track = trackTransfer("first attempt: ");
  let head: { received: number; total: number } | null = null;
  try {
    await fetchArtifact(url, {
      signal: controller.signal,
      onProgress: (received, total) => {
        track(received, total);
        head = { received, total };
        if (total && received >= total / 2) controller.abort();
      },
    });
  } catch (error) {
    if ((error as Error).name !== "AbortError") throw error;
  }
  const first = head as { received: number; total: number } | null;
  if (!first) {
    pane.write("warn", "nothing to resume", "The transfer finished before it could be interrupted.");
    return;
  }
  const tail = await fetchArtifact(url, { range: `bytes=${first.received}-`, onProgress: trackTransfer("resumed: ") });
  const rejoined = first.received + tail.received;
  const ok = rejoined === first.total;
  const ms = Math.round(performance.now() - started);
  pane.write(
    ok ? "ok" : "err",
    ok
      ? `resumed transfer reassembled exactly (${kb(rejoined)} in ${ms} ms)`
      : `resumed transfer lost bytes: ${rejoined} of ${first.total}`,
    [
      `aborted after   ${first.received} of ${first.total} bytes`,
      `resume request  Range: bytes=${first.received}-`,
      `resume response HTTP ${tail.status}  ${tail.contentRange || ""}`,
      `rejoined        ${rejoined} bytes`,
    ].join("\n"),
  );
}
