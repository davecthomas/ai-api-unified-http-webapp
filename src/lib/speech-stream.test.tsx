// A speech stream that ends with `done`, and one that stops before its text does.

import { renderSpeechStream } from "./speech-stream";
import { pane, useResponse } from "@/stores/response";

const event = (name: string, data: object) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
// A tenth of a second of silence at 24 kHz.
const audio = btoa("\0".repeat(4800));
const start = event("start", {
  engine: "google",
  model: "gemini-3.8-flash-tts",
  voice_id: "Kore",
  audio_format: { sample_rate_hz: 24_000 },
});
const stream = (...events: string[]) => new Response(events.join(""), { headers: { "content-type": "text/event-stream" } });
const play = (response: Response) => renderSpeechStream(response, performance.now(), { stop: () => {} });

beforeEach(() => {
  pane.reset();
  URL.createObjectURL = () => "blob:clip";
});

it("reports a whole speech as done", async () => {
  const done = await play(stream(start, event("audio", { audio }), event("done", { usd_cost: "0.001" })));
  expect(done).not.toHaveProperty("error");
  expect(useResponse.getState().tone).toBe("ok");
});

it("says the speech was cut off, keeps what came, and shows what it cost", async () => {
  const error = { error: "stream_failed", detail: "ended early", usd_total: "0.0018", estimated_calls: 1 };
  const result = await play(stream(start, event("audio", { audio }), event("error", error)));
  const shown = useResponse.getState();
  expect(result).toMatchObject({ error: "stream_failed", usd_total: "0.0018", engine: "google", model: "gemini-3.8-flash-tts" });
  expect(shown.heading).toMatch(/cut off after 0\.1 s/);
  expect(shown.hint).toMatch(/not the whole text/);
  expect(shown.previews[0].caption).toMatch(/^cut off · Kore/);
  expect(shown.chips.map((c) => c.text)).toEqual(expect.arrayContaining(["failed, cost $0.0018", "cost estimated"]));
});

it("does not claim speech was cut off when none came", async () => {
  await play(stream(start, event("error", { error: "stream_failed", detail: "lost" })));
  expect(useResponse.getState().heading).toMatch(/before any speech/);
});
