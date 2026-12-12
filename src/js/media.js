// Generated images, video, and speech: the response carries references, and
// each referenced artifact is then fetched with its own progress bar.

import * as connection from "./connection.js";
import * as http from "./http.js";
import * as pane from "./response.js";
import { kb, pretty } from "./dom.js";

// Fetch an artifact and report progress from Content-Length. This is the whole
// mechanism: no side channel, no framing. A body read incrementally and a
// length header are enough. The same credential that made it fetches it,
// because a user token's artifacts are stored under that user.
export async function fetchArtifact(url, { onProgress, range, signal } = {}) {
  const headers = { authorization: `Bearer ${connection.bearer()}` };
  if (range) headers.range = range;

  const response = await fetch(url, { headers, signal });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  const total = Number(response.headers.get("content-length")) || 0;
  const reader = response.body.getReader();
  const parts = [];
  let received = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    if (onProgress) onProgress(received, total);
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

export async function renderImages(payload, { started }) {
  const refs = payload.artifacts || [];
  pane.write("ok", `generated ${refs.length} image(s), downloading…`, pretty(payload));

  for (const [index, ref] of refs.entries()) {
    const label = refs.length > 1 ? `image ${index + 1}/${refs.length}: ` : "";
    const result = await fetchArtifact(connection.base() + ref.url_path, {
      onProgress: pane.trackTransfer(label),
    });
    pane.preview(result.bytes, result.mime, `${ref.artifact_id.slice(0, 8)}… ${kb(result.received)}`);
  }

  const ms = Math.round(performance.now() - started);
  pane.write("ok", `${refs.length} image(s) generated and downloaded in ${ms} ms`, pretty(payload));
}

export async function renderSpeech(payload, { started }) {
  const ref = payload.artifact;
  pane.write("ok", "synthesized, downloading…", pretty(payload));
  const result = await fetchArtifact(connection.base() + ref.url_path, {
    onProgress: pane.trackTransfer(""),
  });
  const seconds = payload.duration_seconds;
  const audio = pane.preview(
    result.bytes,
    result.mime,
    `${payload.voice_id || "default voice"} · ${kb(result.received)}` +
      (seconds ? ` · ${seconds.toFixed(1)}s` : ""),
  );
  const ms = Math.round(performance.now() - started);
  pane.write("ok", `speech ready in ${ms} ms`, pretty(payload));
  return { audio, blob: result.bytes };
}

// Follow a job's published progress, then download what it produced. The
// estimated flag decides how the bar is drawn: a figure derived from elapsed
// time must not look like one derived from bytes.
export async function followVideo(job, { endpoint, started }) {
  pane.showPhase(pane.els.generate);
  pane.els.generateDetail.textContent = "queued";
  pane.write("muted", `job ${job.job_id} queued…`, pretty(job));

  const events = await http.send(endpoint, {
    method: "GET",
    path: `/v1/videos/${job.job_id}/events`,
  });
  let failure = null;

  for await (const { event, data } of http.events(events)) {
    if (event === "progress") {
      pane.els.generateBar.value = data.percent || 0;
      pane.els.generate.classList.toggle("estimated", data.estimated === true);
      pane.els.generateDetail.textContent = `${data.status} ${Math.round(data.percent || 0)}%`;
    } else if (event === "done") {
      break;
    } else if (event === "error") {
      failure = (data && (data.detail || data.error)) || "generation failed";
      break;
    }
  }

  if (failure) {
    pane.write("err", `job ${job.job_id} failed`, failure);
    return;
  }

  pane.els.generateBar.value = 100;
  pane.els.generate.classList.remove("estimated");
  pane.els.generateDetail.textContent = "complete 100%";

  const status = await (
    await http.send(endpoint, { method: "GET", path: `/v1/videos/${job.job_id}` })
  ).json();

  for (const ref of status.artifacts || []) {
    const result = await fetchArtifact(connection.base() + ref.url_path, {
      onProgress: pane.trackTransfer(""),
    });
    pane.preview(result.bytes, result.mime, `${ref.artifact_id.slice(0, 8)}… ${kb(result.received)}`);
  }

  const ms = Math.round(performance.now() - started);
  pane.write("ok", `video ready and downloaded in ${ms} ms`, pretty(status));
  pane.chips(status);
}

// Fetch one artifact by id, optionally proving that a dropped transfer resumes
// rather than starting over.
export async function renderDirectFetch({ values, started }) {
  const url = `${connection.base()}/v1/artifacts/${encodeURIComponent(values.artifact_id)}/content`;

  if (!values.simulate_a_dropped_transfer) {
    const result = await fetchArtifact(url, { onProgress: pane.trackTransfer("") });
    pane.preview(result.bytes, result.mime, `${kb(result.received)}`);
    const ms = Math.round(performance.now() - started);
    pane.write("ok", `downloaded ${kb(result.received)} in ${ms} ms`, `HTTP ${result.status} · ${result.mime}`);
    return;
  }

  // Abort partway, then ask for the rest. The two halves are rejoined and the
  // total compared, because a resumed transfer that quietly loses bytes would
  // look like a success.
  const controller = new AbortController();
  const track = pane.trackTransfer("first attempt: ");
  let head = null;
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
    if (error.name !== "AbortError") throw error;
  }

  if (!head) {
    pane.write("warn", "nothing to resume", "The transfer finished before it could be interrupted.");
    return;
  }

  const tail = await fetchArtifact(url, {
    range: `bytes=${head.received}-`,
    onProgress: pane.trackTransfer("resumed: "),
  });

  const rejoined = head.received + tail.received;
  const ok = rejoined === head.total;
  const ms = Math.round(performance.now() - started);
  pane.write(
    ok ? "ok" : "err",
    ok
      ? `resumed transfer reassembled exactly (${kb(rejoined)} in ${ms} ms)`
      : `resumed transfer lost bytes: ${rejoined} of ${head.total}`,
    [
      `aborted after   ${head.received} of ${head.total} bytes`,
      `resume request  Range: bytes=${head.received}-`,
      `resume response HTTP ${tail.status}  ${tail.contentRange || ""}`,
      `rejoined        ${rejoined} bytes`,
    ].join("\n"),
  );
}
