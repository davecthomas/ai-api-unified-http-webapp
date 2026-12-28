// POST /v1/speech/stream and /v1/speech/dialogue/stream: speech played as the
// provider makes it (gateway 3.8.0).
//
// `start` names the voice and the sample rate, each `audio` event holds raw
// PCM in base64, and `done` carries the request's record. A failure after the
// first audio arrives in-band as `error`, with what had been billed; from
// gateway 3.10.0 that includes speech that stops before its text does. Closing
// the connection stops the speech, and what was already made is still billed.

import { StreamPlayer } from "@/components/voice/StreamPlayer";
import { kindOf } from "@/lib/errors";
import { explain } from "@/lib/explain";
import { kb, pretty } from "@/lib/format";
import { events, responseHeaders } from "@/lib/http";
import { fromBase64, PcmPlayer } from "@/lib/pcm-player";
import { pane } from "@/stores/response";
import { useUi } from "@/stores/ui";
import type { Body } from "@/endpoints/types";

const DEFAULT_RATE = 24_000;

function voicesOf(start: Body): string {
  const many = start.speaker_voices as Record<string, string> | undefined;
  if (many)
    return Object.entries(many)
      .map(([speaker, voice]) => `${speaker}: ${voice}`)
      .join(", ");
  return String(start.voice_id || "default voice");
}

// One stream speaks at a time: a new one silences the last.
let current: PcmPlayer | null = null;

export async function renderSpeechStream(response: Response, started: number, { stop }: { stop: () => void }): Promise<Body | null> {
  current?.stop();
  const player = new PcmPlayer();
  current = player;
  const elapsed = () => Math.round(performance.now() - started);
  let opened: Body = {};
  let ended: Body | null = null;

  const halt = () => {
    player.stop();
    stop();
  };
  const draw = (voices: string, cutOff = false) =>
    pane.extra(<StreamPlayer player={player} voices={voices} cutOff={cutOff} onStop={halt} />);

  // Leaving the screen ends the speech: nobody can see its Stop button any more.
  const screen = useUi.getState().active;
  const left = () => useUi.getState().active !== screen;
  const unwatch = useUi.subscribe(() => left() && halt());
  void player.settled.then(unwatch);

  pane.status("pending", "stream open, waiting for the first audio…");
  draw("");
  try {
    for await (const { event, data } of events(response)) {
      const d = (data || {}) as Body;
      if (event === "start") {
        opened = d;
        const format = d.audio_format as { sample_rate_hz?: number } | undefined;
        player.start(format?.sample_rate_hz || DEFAULT_RATE);
        draw(voicesOf(d));
      } else if (event === "audio") {
        player.push(fromBase64(String(d.audio ?? "")), elapsed());
        pane.status("pending", `speaking… first audio after ${player.snapshot().firstAudioMs} ms`);
      } else if (event === "done" || event === "error") {
        ended = event === "error" ? { ...d, error: d.error || "stream_failed" } : d;
      }
    }
  } catch (error) {
    if (kindOf(error) !== "aborted") {
      player.stop();
      throw error;
    }
    player.stop();
    const cut = { engine: opened.engine, model: opened.model, usd_cost: null };
    if (left()) return cut;
    keep(player, opened);
    pane.status("muted", `stopped after ${player.snapshot().received.toFixed(1)} s of speech`);
    // The gateway's record went with the connection, so the page cannot say what it cost.
    pane.chips(cut, responseHeaders(response));
    pane.hint("Stopping closed the connection, so the gateway's cost for this never arrived. The speech already made is billed.");
    return cut;
  }

  // An error event does not name who was speaking, and the start event did.
  const result: Body = {
    engine: opened.engine,
    model: opened.model,
    ...(ended ?? { error: "stream_failed", detail: "The stream closed with no done event." }),
  };
  // What arrived still plays to its end, but it must not pass for the whole text.
  const cutOff = Boolean(result.error) && player.snapshot().received > 0;
  player.end();
  keep(player, opened, cutOff);
  const { received, firstAudioMs } = player.snapshot();
  pane.result(response.status, elapsed());
  if (result.error) {
    pane.write(
      "err",
      cutOff ? `the speech was cut off after ${received.toFixed(1)} s, before the end of the text` : "the stream failed before any speech",
      pretty(result),
    );
    pane.hint(explain(response.status, JSON.stringify(result), { speech: cutOff || result.error === "provider_refused" }));
    if (cutOff) draw(voicesOf(opened), true);
  } else {
    pane.write(
      "ok",
      `first audio after ${firstAudioMs ?? "?"} ms, all ${received.toFixed(1)} s received in ${elapsed()} ms`,
      pretty(result),
    );
  }
  pane.chips(result, responseHeaders(response));
  return result;
}

function keep(player: PcmPlayer, opened: Body, cutOff = false) {
  const clip = player.wav();
  if (clip)
    pane.preview(
      clip,
      clip.type,
      [cutOff && "cut off", voicesOf(opened), opened.model, kb(clip.size), `${player.snapshot().received.toFixed(1)}s`]
        .filter(Boolean)
        .join(" · "),
    );
}
