// Rendering the gateway's own SSE streams as they arrive.
//
// Completions send `chunk` events with text and finish with `done`, which
// names the model that answered and its cost. A streamed conversation turn
// sends `chunk` events (text, or thinking with include_thinking) and finishes
// with `done` carrying the whole turn a buffered call would return. Either can
// end with an `error` event instead: the 200 status line was already sent when
// the stream broke, so the failure arrives in-band and is still a failure.
//
// Buffering the whole body first would display a finished answer and prove
// nothing about streaming, so every event is drawn the moment it is read.

import * as http from "./http.js";
import * as pane from "./response.js";
import { pretty } from "./dom.js";

// onText(text, thinking) is called with the running text after each chunk, so
// a screen can draw it somewhere other than the raw pane.
export async function render(response, started, { turn = false, onText } = {}) {
  let text = "";
  let thinking = "";
  let chunks = 0;
  let keepalives = 0;
  let done = null;

  pane.status("ok", "stream open…");
  pane.out("");

  const show = () => {
    pane.out((thinking ? `[thinking]\n${thinking}\n\n[answer]\n` : "") + text);
    if (onText) onText(text, thinking);
  };

  for await (const { event, data } of http.events(response)) {
    const ms = Math.round(performance.now() - started);
    if (event === "comment") {
      keepalives += 1;
      pane.status("ok", `waiting… ${keepalives} keepalive(s), ${ms} ms — this engine sends the turn in one piece`);
    } else if (event === "chunk") {
      chunks += 1;
      if (data.thinking) thinking += data.thinking;
      if (data.text) text += data.text;
      pane.status("ok", `streaming… ${chunks} chunks, ${ms} ms`);
      show();
    } else if (event === "done") {
      done = data;
      pane.status("ok", `stream complete → ${data.chunks ?? chunks} chunks, ${ms} ms`);
      pane.chips(data);
      if (turn) {
        pane.out(
          (data.thinking_text ? `[thinking]\n${data.thinking_text}\n\n[answer]\n` : "") +
            (data.text || text) +
            `\n\n--- done event ---\n${pretty(data)}`,
        );
      }
    } else if (event === "error") {
      done = { ...data, error: data.error || "stream_error" };
      pane.status("err", `stream failed after ${data.chunks_delivered ?? chunks} chunks`);
      pane.out(`${text}\n\n--- ${data.error} ---\n${data.detail || ""}`);
    }
  }
  return done;
}
