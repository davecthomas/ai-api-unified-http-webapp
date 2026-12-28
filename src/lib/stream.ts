// The gateway's own SSE streams, drawn as they arrive.
//
// Completions send `chunk` events with text and end with `done`, which names
// the model that answered and its cost. A streamed conversation turn sends
// `chunk` events (text, or thinking with include_thinking) and ends with a
// `done` carrying the whole turn. Either can end with an `error` event. Its
// 200 status line went out before the stream broke, so the failure arrives
// in-band and is still a failure. Buffering first would show a finished
// answer and prove nothing about streaming.

import { events, responseHeaders } from "@/lib/http";
import { pretty } from "@/lib/format";
import { pane } from "@/stores/response";
import type { Body } from "@/endpoints/types";

export async function renderStream(
  response: Response,
  started: number,
  { turn = false, onText }: { turn?: boolean; onText?: (text: string, thinking: string) => void } = {},
): Promise<Body | null> {
  let text = "";
  let thinking = "";
  let chunks = 0;
  let keepalives = 0;
  let done: Body | null = null;

  pane.status("pending", "stream open…");
  pane.out("");
  const show = () => {
    pane.out((thinking ? `[thinking]\n${thinking}\n\n[answer]\n` : "") + text);
    onText?.(text, thinking);
  };

  for await (const { event, data } of events(response)) {
    const ms = Math.round(performance.now() - started);
    const d = (data || {}) as Body;
    if (event === "comment") {
      keepalives += 1;
      pane.status(
        "pending",
        `waiting… ${keepalives} keepalive(s), ${ms} ms — no text yet: the model is thinking or running a tool, or this engine sends its answer whole`,
      );
    } else if (event === "chunk") {
      chunks += 1;
      if (d.thinking) thinking += String(d.thinking);
      if (d.text) text += String(d.text);
      pane.status("pending", `streaming… ${chunks} chunks, ${ms} ms`);
      show();
    } else if (event === "done") {
      done = d;
      pane.status("ok", `stream complete → ${d.chunks ?? chunks} chunks, ${ms} ms`);
      pane.result(response.status, ms);
      pane.chips(d, responseHeaders(response));
      if (turn) {
        pane.out(
          (d.thinking_text ? `[thinking]\n${d.thinking_text}\n\n[answer]\n` : "") +
            String(d.text || text) +
            `\n\n--- done event ---\n${pretty(d)}`,
        );
      }
    } else if (event === "error") {
      done = { ...d, error: d.error || "stream_error" };
      pane.status("err", `stream failed after ${d.chunks_delivered ?? chunks} chunks`);
      pane.out(`${text}\n\n--- ${d.error} ---\n${d.detail || ""}`);
      // What the provider billed before the stream broke.
      pane.chips(done, responseHeaders(response));
    }
  }
  return done;
}
