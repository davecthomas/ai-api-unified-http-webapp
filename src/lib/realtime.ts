// WS /v1/speech-to-speech: one live spoken conversation through the gateway,
// as the sample console holds one.
//
// The browser cannot set headers on a WebSocket. So the key or user token goes
// in session.start's `authorization` field (never the query string, which the
// gateway refuses to read). An AudioWorklet captures the microphone and
// resamples it to 16 kHz 16-bit PCM. The audio goes out as binary frames for
// the whole session, silence included: Nova plays its reply on a clock the
// input audio drives. The model's voice comes back as 24 kHz PCM and is
// scheduled on an AudioContext, gap-free, and dropped at once on `interrupted`.
//
// The echo guard sends silence while the reply plays (and half a second
// after). Through speakers, the model then does not hear itself and interrupt.
// With headphones, turn it off to talk over the model.
//
// A session can be shown a picture (an `image` frame, where the capabilities
// say supports_image_input). It can carry the last session's exchanges in as
// `history`. It can also choose what happens when the conversation outgrows the
// model's context (`context_overflow`).
//
// This module holds no React. The screen subscribes to a Session and draws
// whatever it holds, so the socket and audio logic can be read on its own.

import { connection } from "@/stores/connection";
import { useLedger } from "@/stores/ledger";
import type { Tags } from "@/stores/context";
import { json, send } from "@/lib/http";
import { failureLine } from "@/lib/errors";
import type { ToolOutcome, ToolSpec } from "@/lib/tools";

export const IN_RATE = 16000;
export const OUT_RATE = 24000;
const FRAME_SAMPLES = 512; // 32 ms at 16 kHz, 1,024 bytes
const ECHO_TAIL = 0.5; // seconds the mic stays off after the last reply audio
const MAX_SIDE = 1024; // pictures are scaled to fit, which also caps their tokens
const KEEP_BYTES = 1_000_000;

export const DEFAULT_SYSTEM = "You are a friendly voice assistant. Keep answers short and conversational.";

export const END_REASONS: Record<string, string> = {
  client: "Stopped",
  max_duration: "Reached the session limit",
  idle: "Ended after a long silence",
  provider_closed: "The provider ended it",
  error: "Ended by an error",
};

// The gateway's close codes, for a socket that closes without saying why.
const CLOSE_CODES: Record<number, string> = {
  1006: "the connection dropped: is the gateway running?",
  1011: "the provider or the service failed",
  4400: "a bad frame, or a session config the model cannot serve",
  4401: "no valid key or token",
  4403: "the caller may not use speech to speech, or the model is denied",
  4408: "no session.start within 10 seconds",
  4429: "rate limited, too many open sessions, or the provider is throttling",
};

// --- Capabilities ----------------------------------------------------------

export interface Voice {
  voice_id: string;
  locale: string;
  gender: string | null;
  polyglot?: boolean;
  /** Further languages a voice speaks beyond its own locale. */
  other_locales?: string[];
}

export interface Capabilities {
  engine: string;
  model: string;
  voices: Voice[];
  default_voice_id?: string;
  turn_detection_modes?: string[];
  context_overflow_modes?: string[];
  context_window_length?: number;
  max_output_tokens?: number;
  max_session_seconds?: number;
  idle_timeout_seconds?: number | null;
  supports_text_input?: boolean;
  supports_tool_use?: boolean;
  supports_image_input?: boolean;
  supports_history?: boolean;
  supports_sampling_parameters?: boolean;
  supports_turn_detection_sensitivity?: boolean;
}

// No provider call and no credential needed, so it is cheap to ask on every
// engine or model change. The profile header goes along, since a profile can
// name its own speech model.
export async function fetchCapabilities(engine: string, model: string): Promise<Capabilities> {
  const q = new URLSearchParams();
  if (engine) q.set("engine", engine);
  if (model) q.set("model", model);
  const query = q.toString();
  const response = await send({ method: "GET", profile: true }, { path: `/v1/speech-to-speech/capabilities${query ? `?${query}` : ""}` });
  return json<Capabilities>(response);
}

// --- Frames ------------------------------------------------------------------

export interface Exchange {
  role: "user" | "assistant";
  text: string;
}

export interface SessionOptions {
  engine: string;
  model: string;
  voice_id: string;
  turn_detection: string;
  sensitivity: string;
  context_overflow: string;
  max_output_tokens: number | null;
  temperature: number | null;
  top_p: number | null;
  system_prompt: string;
  history: Exchange[];
  tools: ToolSpec[];
  tool_choice: string;
  tags: Tags | null;
  purpose?: string | null;
  /** Runs a tool the model calls; the page answers every call itself. */
  runTool: (name: string, input: Record<string, unknown>) => ToolOutcome;
}

export interface Usage {
  input_speech_tokens?: number;
  input_text_tokens?: number;
  output_speech_tokens?: number;
  output_text_tokens?: number;
  input_image_tokens?: number;
  cached_input_speech_tokens?: number;
  cached_input_text_tokens?: number;
  cached_input_image_tokens?: number;
  transcription_audio_seconds?: number;
  usd_cost?: string | null;
}

export interface SessionStarted {
  session_id: string;
  engine: string;
  model: string;
  voice_id: string;
  turn_detection: string | null;
  context_overflow: string | null;
  max_session_seconds: number;
}

export interface SessionEnded {
  reason: string;
  usage?: Usage;
}

export type Line =
  | { id: number; kind: "speech"; role: "user" | "assistant"; text: string; final: boolean; typed?: boolean }
  | { id: number; kind: "image"; url: string; label: string }
  | { id: number; kind: "note"; text: string; tone: "info" | "error" | "tool" };

type NewLine = { [K in Line["kind"]]: Omit<Extract<Line, { kind: K }>, "id"> }[Line["kind"]];

export type Status = "connecting" | "listening" | "hearing you" | "thinking" | "closing" | "ended";

/** What the big control shows: the status, refined by the mic and playback. */
export type Phase = Status | "speaking" | "muted";

export function totalTokens(u: Usage | null): number | null {
  if (!u) return null;
  return (
    (u.input_speech_tokens || 0) +
    (u.output_speech_tokens || 0) +
    (u.input_text_tokens || 0) +
    (u.output_text_tokens || 0) +
    (u.input_image_tokens || 0)
  );
}

/** session.start without the credential, which is added only as it is sent. */
export function buildStartFrame(o: SessionOptions): Record<string, unknown> {
  const start: Record<string, unknown> = {
    type: "session.start",
    system_prompt: o.system_prompt || DEFAULT_SYSTEM,
    input_sample_rate_hertz: IN_RATE,
    output_sample_rate_hertz: OUT_RATE,
  };
  if (o.engine) start.engine = o.engine;
  if (o.model) start.model = o.model;
  if (o.voice_id) start.voice_id = o.voice_id;
  if (o.turn_detection) start.turn_detection = o.turn_detection;
  if (o.sensitivity) start.turn_detection_sensitivity = o.sensitivity;
  if (o.context_overflow) start.context_overflow = o.context_overflow;
  if (o.max_output_tokens) start.max_output_tokens = o.max_output_tokens;
  if (o.temperature !== null) start.temperature = o.temperature;
  if (o.top_p !== null) start.top_p = o.top_p;
  if (o.history.length) start.history = o.history;
  if (o.tools.length) start.tools = o.tools;
  if (o.tool_choice && o.tools.some((t) => t.name === o.tool_choice)) start.tool_choice = o.tool_choice;
  if (o.tags) start.tags = o.tags;
  if (o.purpose) start.purpose = o.purpose;
  return start;
}

// What a session said, as session.start's `history`: finished spoken or typed
// exchanges, without notes or pictures.
export function historyOf(lines: Line[]): Exchange[] {
  return lines.flatMap((line) =>
    line.kind === "speech" && line.final && line.text.trim() ? [{ role: line.role, text: line.text.trim() }] : [],
  );
}

let lastHistory: Exchange[] = [];

/** The last session's exchanges, for "continue"; kept while the page is open. */
export function previousExchanges(): Exchange[] {
  return lastHistory;
}

// A picture as the image frame takes it: small ones as they are, large ones
// redrawn to fit MAX_SIDE as JPEG.
export async function prepareImage(blob: Blob): Promise<{ blob: Blob; mime: string }> {
  const kept = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && blob.size <= KEEP_BYTES && kept.includes(blob.type)) {
    bitmap.close();
    return { blob, mime: blob.type };
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!out) throw new Error("the picture could not be re-encoded");
  return { blob: out, mime: "image/jpeg" };
}

type Frame = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

// --- One session -------------------------------------------------------------

export class Session {
  readonly options: SessionOptions;
  readonly startFrame: Record<string, unknown>;
  status: Status = "connecting";
  /** True while the browser asks whether this page may use the microphone. */
  awaitingMic = false;
  muted = false;
  echoGuard = true;
  lines: Line[] = [];
  usage: Usage | null = null;
  info: SessionStarted | null = null;
  ended: SessionEnded | null = null;
  startedAt: number | null = null;
  endedAt: number | null = null;
  closeCode: number | null = null;
  idleLimit: number | null = null;
  lastUserActivity = performance.now();
  inputAnalyser: AnalyserNode | null = null;
  outputAnalyser: AnalyserNode | null = null;
  /** Called as the session opens and closes. Cleared when the screen goes away. */
  hooks: { started?: (s: Session) => void; closed?: (s: Session) => void } = {};

  private audio: AudioContext | null = null;
  private mic: MediaStream | null = null;
  private capture: AudioWorkletNode | null = null;
  private output: GainNode | null = null;
  private ws: WebSocket | null = null;
  private playUntil = 0; // AudioContext time the queued reply ends
  private sources = new Set<AudioBufferSourceNode>();
  private forceClose: ReturnType<typeof setTimeout> | undefined;
  private tornDown = false;
  private aborted = false;
  private listeners = new Set<() => void>();
  private version = 0;
  private seq = 0;

  constructor(options: SessionOptions) {
    this.options = options;
    this.startFrame = buildStartFrame(options);
  }

  // useSyncExternalStore's contract: subscribe, and a snapshot that changes
  // whenever anything worth drawing did.
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = () => this.version;

  private changed() {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  async open() {
    // One context for capture and playback; the browser picks its own rate
    // (usually 48 kHz) and the worklet resamples down, the context up.
    this.audio = new AudioContext();
    // Chrome starts a context suspended without a user gesture; a suspended
    // context runs no worklet, so no audio would reach the model's clock.
    await this.audio.resume();
    if (this.audio.state !== "running") {
      throw new Error("the browser kept audio suspended: press Start yourself (a click, not a script)");
    }
    // The permission prompt can sit open indefinitely; say so rather than
    // look like a socket that will not open.
    this.awaitingMic = true;
    this.changed();
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
    } finally {
      this.awaitingMic = false;
      this.changed();
    }
    await this.audio.audioWorklet.addModule(`${import.meta.env.BASE_URL}pcm-worklet.js`);
    this.capture = new AudioWorkletNode(this.audio, "pcm-capture", {
      processorOptions: { targetRate: IN_RATE, frameSamples: FRAME_SAMPLES },
    });
    const source = this.audio.createMediaStreamSource(this.mic);
    source.connect(this.capture);
    this.inputAnalyser = this.audio.createAnalyser();
    this.inputAnalyser.fftSize = 512;
    source.connect(this.inputAnalyser);
    // The worklet must reach the destination to be pulled; a silent gain does it.
    const sink = this.audio.createGain();
    sink.gain.value = 0;
    this.capture.connect(sink).connect(this.audio.destination);
    // Replies play through one node, so a meter can watch the model's voice.
    this.output = this.audio.createGain();
    this.outputAnalyser = this.audio.createAnalyser();
    this.outputAnalyser.fftSize = 512;
    this.output.connect(this.outputAnalyser);
    this.output.connect(this.audio.destination);

    this.ws = new WebSocket(`${connection.base().replace(/^http/, "ws")}/v1/speech-to-speech`);
    this.ws.binaryType = "arraybuffer";
    this.ws.onopen = () => this.ws?.send(JSON.stringify({ ...this.startFrame, authorization: `Bearer ${connection.bearer()}` }));
    this.ws.onmessage = (e: MessageEvent<ArrayBuffer | string>) => this.receive(e.data);
    this.ws.onclose = (e) => this.closed(e);
    this.capture.port.onmessage = (e: MessageEvent<ArrayBuffer>) => this.sendAudio(e.data);
    this.changed();
  }

  /** Opening failed before the socket was up: say why and let go of the mic. */
  fail(error: unknown) {
    const denied = /Permission|NotAllowed/.test(String(error));
    this.note(`could not start: ${failureLine(error)}${denied ? " — allow the microphone for this page" : ""}`, "error");
    this.status = "ended";
    this.ws?.close();
    this.teardown();
    this.changed();
  }

  get live() {
    return this.status !== "ended";
  }

  /** The model's reply is playing now. */
  get speaking() {
    return Boolean(this.audio && this.playUntil > 0 && this.audio.currentTime < this.playUntil);
  }

  get micOff() {
    if (this.muted) return true;
    return Boolean(this.echoGuard && this.audio && this.playUntil > 0 && this.audio.currentTime < this.playUntil + ECHO_TAIL);
  }

  get phase(): Phase {
    if (this.status === "connecting" || this.status === "closing" || this.status === "ended") return this.status;
    if (this.speaking) return "speaking";
    if (this.muted) return "muted";
    return this.status;
  }

  get elapsed() {
    return this.startedAt ? ((this.endedAt ?? performance.now()) - this.startedAt) / 1000 : 0;
  }

  /** Seconds left before the provider ends a quiet session, once it is near. */
  get idleRemaining(): number | null {
    if (!this.idleLimit || !this.startedAt || !this.live) return null;
    const quiet = (performance.now() - this.lastUserActivity) / 1000;
    return quiet > this.idleLimit - 60 ? Math.max(0, Math.round(this.idleLimit - quiet)) : null;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.changed();
  }

  setEchoGuard(on: boolean) {
    this.echoGuard = on;
    this.changed();
  }

  private sendAudio(buffer: ArrayBuffer) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.status === "connecting" || this.status === "closing") return;
    // Always send a frame: silence keeps the model's clock running.
    this.ws.send(this.micOff ? new ArrayBuffer(buffer.byteLength) : buffer);
  }

  private play(buffer: ArrayBuffer) {
    const samples = new Int16Array(buffer);
    if (!samples.length || !this.audio || !this.output) return;
    const clip = this.audio.createBuffer(1, samples.length, OUT_RATE);
    const channel = clip.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) channel[i] = samples[i] / 0x8000;
    const source = this.audio.createBufferSource();
    source.buffer = clip;
    source.connect(this.output);
    const at = Math.max(this.audio.currentTime + 0.05, this.playUntil);
    source.start(at);
    this.playUntil = at + clip.duration;
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }

  private stopPlayback() {
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    }
    this.sources.clear();
    this.playUntil = this.audio ? this.audio.currentTime : 0;
  }

  private receive(data: ArrayBuffer | string) {
    if (data instanceof ArrayBuffer) {
      this.play(data);
      return;
    }
    let frame: Frame;
    try {
      frame = JSON.parse(data) as Frame;
    } catch {
      return;
    }
    switch (frame.type) {
      case "session.started": {
        const info = frame as unknown as SessionStarted;
        this.info = info;
        this.startedAt = performance.now();
        this.status = "listening";
        if (this.options.history.length) this.note(`continuing from ${this.options.history.length} earlier exchanges`);
        this.hooks.started?.(this);
        break;
      }
      case "transcript":
        this.transcript(frame.role === "user" ? "user" : "assistant", String(frame.text ?? ""), frame.final === true);
        break;
      case "user_speech_started":
        this.status = "hearing you";
        this.lastUserActivity = performance.now();
        break;
      case "user_speech_ended":
        this.status = "thinking";
        this.lastUserActivity = performance.now();
        break;
      case "interrupted":
        this.stopPlayback();
        this.note("interrupted: the page dropped the reply's queued audio");
        break;
      case "turn_end":
        this.status = "listening";
        break;
      case "tool_call": {
        const name = String(frame.name ?? "");
        const input = (frame.input && typeof frame.input === "object" ? frame.input : {}) as Record<string, unknown>;
        const { result, is_error } = this.options.runTool(name, input);
        this.ws?.send(JSON.stringify({ type: "tool_result", tool_call_id: frame.tool_call_id, result, is_error }));
        this.note(`${name}(${JSON.stringify(input)}) → ${JSON.stringify(result)}`, is_error ? "error" : "tool");
        break;
      }
      case "usage":
        this.usage = frame as Usage;
        break;
      case "session.idle_warning":
        this.note(`the provider ends this session in ${num(frame.seconds_remaining)} s unless you speak or type`);
        break;
      case "error":
        this.note(`error ${String(frame.code)}: ${String(frame.message)}`, "error");
        break;
      case "session.ended": {
        const ended = frame as unknown as SessionEnded;
        this.ended = ended;
        if (ended.usage) this.usage = ended.usage;
        this.status = "ended";
        this.endedAt = performance.now();
        break;
      }
      default:
        return;
    }
    this.changed();
  }

  private push(line: NewLine) {
    this.seq += 1;
    this.lines = [...this.lines, { ...line, id: this.seq } as Line];
  }

  private transcript(role: "user" | "assistant", text: string, final: boolean) {
    // The assistant's preview (final: false) arrives before its audio, the
    // spoken text (final: true) after, and replaces it. Engines send previews
    // differently: Nova Sonic a whole sentence at a time, OpenAI Realtime word
    // fragments (" and", "’s"). So a preview that does not repeat the text so
    // far is appended to it.
    const last = this.lines[this.lines.length - 1];
    if (last && last.kind === "speech" && last.role === role && !last.final) {
      let merged = text;
      if (!final && !text.startsWith(last.text)) {
        const sentence = /\S\s+\S/.test(text.trim());
        const gap = sentence && !/\s$/.test(last.text) && !/^\s/.test(text) ? " " : "";
        merged = last.text + gap + text;
      }
      this.lines = [...this.lines.slice(0, -1), { ...last, text: merged, final }];
    } else {
      this.push({ kind: "speech", role, text, final });
    }
    if (role === "user") this.lastUserActivity = performance.now();
  }

  private note(text: string, tone: "info" | "error" | "tool" = "info") {
    this.push({ kind: "note", text, tone });
  }

  private get connected() {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  say(text: string) {
    if (!text || !this.connected) return;
    this.ws?.send(JSON.stringify({ type: "text", text }));
    this.push({ kind: "speech", role: "user", text, final: true, typed: true });
    this.lastUserActivity = performance.now();
    this.changed();
  }

  showImage(data: string, mime: string, label: string, url: string) {
    if (!this.connected) return;
    this.ws?.send(JSON.stringify({ type: "image", data, mime_type: mime }));
    this.push({ kind: "image", url, label });
    this.lastUserActivity = performance.now();
    this.changed();
  }

  /** A picture that could not be sent, said in the transcript. */
  report(text: string) {
    this.note(text, "error");
    this.changed();
  }

  endTurn() {
    if (this.connected) this.ws?.send(JSON.stringify({ type: "turn.end" }));
  }

  stop() {
    if (this.connected && this.status !== "closing") {
      this.status = "closing";
      this.ws?.send(JSON.stringify({ type: "session.end" }));
      // The gateway forwards the final usage, then session.ended, then closes.
      this.forceClose = setTimeout(() => this.ws?.close(), 10000);
    } else if (this.status === "connecting") {
      // Stopped before the socket opened: say so, rather than let the close
      // read as a dropped connection.
      this.aborted = true;
      this.note("stopped before the session opened");
      this.ws?.close();
      this.teardown();
    }
    this.changed();
  }

  /** The screen is going away: end the session quietly and drop the mic now. */
  dispose() {
    this.hooks = {};
    this.stopPlayback();
    this.mic?.getTracks().forEach((t) => t.stop());
    if (this.live) this.stop();
  }

  private closed(event: CloseEvent) {
    clearTimeout(this.forceClose);
    this.closeCode = event.code;
    this.endedAt ??= performance.now();
    if (!this.ended) {
      this.status = "ended";
      if (event.code === 4403 && !this.info) {
        this.note(
          "refused before the handshake (4403): this page's origin is not in the gateway's HTTP_CORS_ORIGINS, or the caller may not use speech to speech",
          "error",
        );
      } else if (event.code !== 1000 && !this.aborted) {
        const why = event.reason || CLOSE_CODES[event.code];
        this.note(`socket closed ${event.code}${why ? `: ${why}` : ""}`, "error");
      }
    }
    this.teardown();
    const said = historyOf(this.lines);
    if (said.length) lastHistory = [...this.options.history, ...said];
    this.record(event.code);
    this.hooks.closed?.(this);
    this.changed();
  }

  private teardown() {
    if (this.tornDown) return;
    this.tornDown = true;
    if (this.capture) this.capture.port.onmessage = null;
    this.mic?.getTracks().forEach((t) => t.stop());
    // Let the queued reply finish playing before the context goes.
    const audio = this.audio;
    const left = audio ? Math.max(0, this.playUntil - audio.currentTime) : 0;
    setTimeout(
      () => {
        if (audio && audio.state !== "closed") void audio.close();
      },
      left * 1000 + 200,
    );
  }

  private record(code: number) {
    const tags = this.options.tags;
    useLedger.getState().record({
      endpoint: "speech-to-speech",
      label: "WS /v1/speech-to-speech",
      path: "/v1/speech-to-speech",
      status: code === 1000 ? 200 : code,
      ms: Math.round(this.elapsed * 1000),
      tags: tags || null,
      customer_id: tags?.customer_id ?? null,
      project_name: tags?.project_name ?? null,
      engine: this.info?.engine ?? null,
      model: this.info?.model ?? null,
      usd_cost: this.usage?.usd_cost ?? null,
      tokens: totalTokens(this.usage),
      error: code === 1000 ? null : `closed ${code}`,
    });
  }
}
