// WS /v1/speech-to-speech: a live spoken conversation, as the sample console
// holds one, through the gateway.
//
// The browser cannot set headers on a WebSocket, so the key or user token goes
// in session.start's `authorization` field (never the query string, which the
// gateway refuses to read). The microphone is captured by an AudioWorklet,
// resampled to 16 kHz 16-bit PCM, and sent as binary frames for the whole
// session, silence included: Nova plays its reply on a clock the input audio
// drives. The model's voice comes back as 24 kHz PCM and is scheduled on an
// AudioContext, gap-free, and dropped at once on `interrupted`.
//
// The echo guard sends silence while the reply plays (and half a second
// after), so through speakers the model does not hear itself and interrupt.
// With headphones, turn it off to talk over the model.
//
// A session can be shown a picture (an `image` frame, where the model's
// capabilities say supports_image_input), carry the last session's exchanges
// in as `history`, and choose what happens when the conversation outgrows the
// model's context (`context_overflow`). Gateway 1.43.0 and 1.44.0 added these.

import { h, usd } from "../dom.js";
import * as connection from "../connection.js";
import * as context from "../context.js";
import * as ledger from "../ledger.js";
import * as pane from "../response.js";
import * as tools from "../tools.js";
import { blobToBase64 } from "../voice.js";

const PREFIX = "ss";
const IN_RATE = 16000;
const OUT_RATE = 24000;
const FRAME_SAMPLES = 512; // 32 ms at 16 kHz, 1,024 bytes
const ECHO_TAIL = 0.5; // seconds the mic stays off after the last reply audio
const DEFAULT_SYSTEM = "You are a friendly voice assistant. Keep answers short and conversational.";
const END_REASONS = {
  client: "stopped",
  max_duration: "reached the session limit",
  idle: "ended after a long silence",
  provider_closed: "the provider ended it",
  error: "ended by an error",
};

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

let live = null; // the one open session, kept across re-renders of the tab
let lastHistory = []; // the last session's exchanges, for "continue"

// Pictures from the classification cases, so a session can be shown one
// without a file to hand.
const SAMPLE_PICTURES = [
  ["sunset_mountains.png", "a sunset over mountains"],
  ["red_circle_blue_square.png", "a red circle and a blue square"],
  ["classify/light_red.png", "a red traffic light"],
  ["classify/gauge_half.png", "a gauge at half"],
  ["classify/chart_volatile.png", "a volatile chart"],
];
const MAX_SIDE = 1024; // pictures are scaled to fit, which also caps their tokens
const KEEP_BYTES = 1_000_000;

// What a session said, as session.start's `history`: finished spoken or typed
// exchanges, without notes or pictures.
function historyOf(lines) {
  return lines
    .filter((line) => !line.note && !line.image && line.final && line.text && line.text.trim())
    .map((line) => ({ role: line.role, text: line.text.trim() }));
}

// A picture as the image frame takes it: small ones as they are, large ones
// redrawn to fit MAX_SIDE as JPEG.
async function prepareImage(blob) {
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
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return { blob: out, mime: "image/jpeg" };
}

// --- One session -------------------------------------------------------------

class Session {
  constructor(options, ui) {
    this.options = options;
    this.ui = ui;
    this.status = "connecting";
    this.muted = false;
    this.echoGuard = true;
    this.lines = []; // {role, text, final} | {note}
    this.usage = null;
    this.started = null;
    this.ended = null;
    this.info = null;
    this.playUntil = 0; // AudioContext time the queued reply ends
    this.sources = new Set();
    this.lastUserActivity = performance.now();
    this.idleLimit = null;
    this.sentFrames = 0;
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
    this.mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    });
    await this.audio.audioWorklet.addModule(new URL("../pcm-worklet.js", import.meta.url));
    this.capture = new AudioWorkletNode(this.audio, "pcm-capture", {
      processorOptions: { targetRate: IN_RATE, frameSamples: FRAME_SAMPLES },
    });
    this.audio.createMediaStreamSource(this.mic).connect(this.capture);
    // The worklet must reach the destination to be pulled; a silent gain does it.
    const sink = this.audio.createGain();
    sink.gain.value = 0;
    this.capture.connect(sink).connect(this.audio.destination);

    const url = connection.base().replace(/^http/, "ws") + "/v1/speech-to-speech";
    this.ws = new WebSocket(url);
    this.ws.binaryType = "arraybuffer";
    this.ws.onopen = () => this.start();
    this.ws.onmessage = (e) => this.receive(e.data);
    this.ws.onclose = (e) => this.closed(e);
    this.capture.port.onmessage = (e) => this.sendAudio(e.data);
  }

  start() {
    const o = this.options;
    const start = {
      type: "session.start",
      authorization: `Bearer ${connection.bearer()}`,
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
    if (o.temperature !== null && o.temperature !== undefined) start.temperature = o.temperature;
    if (o.top_p !== null && o.top_p !== undefined) start.top_p = o.top_p;
    if (o.history && o.history.length) start.history = o.history;
    if (o.time_tool) {
      const tool = tools.TOOLS.find((t) => t.name === "get_current_time");
      start.tools = [{ name: tool.name, description: tool.description, input_schema: tool.input_schema }];
    }
    const tags = context.tags();
    if (tags) start.tags = tags;
    this.startFrame = start;
    this.ws.send(JSON.stringify(start));
  }

  get micOff() {
    if (this.muted) return true;
    return this.echoGuard && this.audio && this.playUntil > 0 && this.audio.currentTime < this.playUntil + ECHO_TAIL;
  }

  sendAudio(buffer) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.status === "connecting" || this.status === "closing") return;
    // Always send a frame: silence keeps the model's clock running.
    this.ws.send(this.micOff ? new ArrayBuffer(buffer.byteLength) : buffer);
    this.sentFrames += 1;
    if (this.sentFrames % 16 === 0) this.ui.status();
  }

  play(buffer) {
    const samples = new Int16Array(buffer);
    if (!samples.length) return;
    const clip = this.audio.createBuffer(1, samples.length, OUT_RATE);
    const channel = clip.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) channel[i] = samples[i] / 0x8000;
    const source = this.audio.createBufferSource();
    source.buffer = clip;
    source.connect(this.audio.destination);
    const at = Math.max(this.audio.currentTime + 0.05, this.playUntil);
    source.start(at);
    this.playUntil = at + clip.duration;
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }

  stopPlayback() {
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

  receive(data) {
    if (data instanceof ArrayBuffer) {
      this.play(data);
      return;
    }
    let frame;
    try {
      frame = JSON.parse(data);
    } catch {
      return;
    }
    switch (frame.type) {
      case "session.started":
        this.info = frame;
        this.started = performance.now();
        this.status = "listening";
        this.note(`${frame.engine} · ${frame.model} · voice ${frame.voice_id} · turn detection ${frame.turn_detection || "default"}` +
          `${frame.context_overflow ? ` · on overflow ${frame.context_overflow}` : ""} · limit ${clock(frame.max_session_seconds)} · session ${frame.session_id}`);
        if (this.options.history && this.options.history.length) this.note(`continuing from ${this.options.history.length} earlier exchanges`);
        break;
      case "transcript":
        this.transcript(frame);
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
        this.note("interrupted: the reply's queued audio was dropped");
        break;
      case "turn_end":
        this.status = "listening";
        break;
      case "tool_call": {
        const { result, is_error } = tools.run(frame.name, frame.input || {});
        this.ws.send(JSON.stringify({ type: "tool_result", tool_call_id: frame.tool_call_id, result, is_error }));
        this.note(`tool ${frame.name}(${JSON.stringify(frame.input || {})}) → ${JSON.stringify(result)}`);
        break;
      }
      case "usage":
        this.usage = frame;
        break;
      case "session.idle_warning":
        this.note(`the provider ends this session in ${frame.seconds_remaining} s unless you speak or type`);
        break;
      case "error":
        this.note(`error ${frame.code}: ${frame.message}`, "error");
        break;
      case "session.ended":
        this.ended = frame;
        if (frame.usage) this.usage = frame.usage;
        this.status = "ended";
        break;
      default:
        break;
    }
    this.ui.transcript();
    this.ui.status();
  }

  transcript({ role, text, final }) {
    // The assistant's preview (final: false) arrives before its audio, the
    // spoken text (final: true) after, and replaces it. Engines send previews
    // differently: Nova Sonic a whole sentence at a time, OpenAI Realtime word
    // fragments (" and", "’s"), so a preview that does not repeat the text so
    // far is appended to it.
    const last = this.lines[this.lines.length - 1];
    if (last && last.role === role && !last.final) {
      if (final || text.startsWith(last.text)) last.text = text;
      else {
        const sentence = /\S\s+\S/.test(text.trim());
        const gap = sentence && !/\s$/.test(last.text) && !/^\s/.test(text) ? " " : "";
        last.text += gap + text;
      }
      last.final = final;
    } else {
      this.lines.push({ role, text, final });
    }
    if (role === "user") this.lastUserActivity = performance.now();
  }

  note(text, kind = "note") {
    this.lines.push({ note: text, kind });
  }

  say(text) {
    if (!text || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: "text", text }));
    this.lines.push({ role: "user", text, final: true, typed: true });
    this.lastUserActivity = performance.now();
    this.ui.transcript();
  }

  showImage(data, mime, label, url) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: "image", data, mime_type: mime }));
    this.lines.push({ role: "user", image: url, text: label, final: true });
    this.lastUserActivity = performance.now();
    this.ui.transcript();
  }

  endTurn() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: "turn.end" }));
  }

  stop() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.status !== "closing") {
      this.status = "closing";
      this.ws.send(JSON.stringify({ type: "session.end" }));
      // The gateway forwards the final usage, then session.ended, then closes.
      this.forceClose = setTimeout(() => this.ws && this.ws.close(), 10000);
    } else {
      this.teardown();
    }
    this.ui.status();
  }

  closed(event) {
    clearTimeout(this.forceClose);
    if (!this.ended) {
      this.status = "ended";
      if (event.code === 4403 && !this.info) this.note("refused before the handshake (4403): this page's origin is not in the gateway's HTTP_CORS_ORIGINS, or the caller may not use speech to speech", "error");
      else if (event.code !== 1000) this.note(`socket closed ${event.code}${event.reason ? `: ${event.reason}` : ""}`, "error");
    }
    this.teardown();
    const said = historyOf(this.lines);
    if (said.length) lastHistory = [...(this.options.history || []), ...said];
    this.record(event.code);
    this.ui.transcript();
    this.ui.status();
    this.ui.done();
  }

  teardown() {
    if (this.capture) this.capture.port.onmessage = null;
    if (this.mic) this.mic.getTracks().forEach((t) => t.stop());
    // Let the queued reply finish playing before the context goes.
    const left = this.audio ? Math.max(0, this.playUntil - this.audio.currentTime) : 0;
    const audio = this.audio;
    setTimeout(() => audio && audio.state !== "closed" && audio.close(), left * 1000 + 200);
  }

  record(code) {
    const seconds = this.started ? (performance.now() - this.started) / 1000 : 0;
    ledger.record({
      endpoint: "speech-to-speech",
      label: "WS /v1/speech-to-speech",
      path: "/v1/speech-to-speech",
      status: code === 1000 ? 200 : code,
      ms: Math.round(seconds * 1000),
      tags: (this.startFrame && this.startFrame.tags) || null,
      customer_id: (this.startFrame && this.startFrame.tags && this.startFrame.tags.customer_id) || null,
      project_name: (this.startFrame && this.startFrame.tags && this.startFrame.tags.project_name) || null,
      engine: this.info && this.info.engine,
      model: this.info && this.info.model,
      usd_cost: this.usage && this.usage.usd_cost,
      tokens: this.usage ? ["input_speech_tokens", "output_speech_tokens", "input_text_tokens", "output_text_tokens", "input_image_tokens"].reduce((n, k) => n + (this.usage[k] || 0), 0) : null,
      error: code === 1000 ? null : `closed ${code}`,
    });
  }

  statusLine() {
    const parts = [];
    if (this.status === "ended") {
      const reason = this.ended ? END_REASONS[this.ended.reason] || this.ended.reason : "ended";
      parts.push(`${reason}${this.started ? ` after ${clock((performance.now() - this.started) / 1000)}` : ""}`);
    } else {
      let state = this.status;
      if (!["connecting", "closing"].includes(state)) {
        if (this.muted) state = "muted";
        else if (this.micOff) state = "model speaking · mic off";
      }
      parts.push(`● ${state}`);
      if (this.started) {
        const elapsed = (performance.now() - this.started) / 1000;
        parts.push(`${clock(elapsed)}${this.info ? ` / ${clock(this.info.max_session_seconds)}` : ""}`);
        if (this.idleLimit) {
          const quiet = (performance.now() - this.lastUserActivity) / 1000;
          if (quiet > this.idleLimit - 60) parts.push(`ends in ${Math.max(0, Math.round(this.idleLimit - quiet))} s without speech`);
        }
      }
    }
    const u = this.usage;
    if (u) {
      const n = (x) => (x || 0).toLocaleString();
      parts.push(`speech tokens in ${n(u.input_speech_tokens)} out ${n(u.output_speech_tokens)} · text in ${n(u.input_text_tokens)} out ${n(u.output_text_tokens)}`);
      // Gateway 1.44.0: image tokens, cached input, and transcribed seconds.
      if (u.input_image_tokens) parts.push(`image in ${n(u.input_image_tokens)}`);
      const cached = (u.cached_input_speech_tokens || 0) + (u.cached_input_text_tokens || 0) + (u.cached_input_image_tokens || 0);
      if (cached) parts.push(`cached in ${n(cached)}`);
      if (u.transcription_audio_seconds) parts.push(`transcribed ${Number(u.transcription_audio_seconds).toFixed(1)} s`);
      if (u.usd_cost !== null && u.usd_cost !== undefined) parts.push(usd(u.usd_cost) || "$0");
    }
    return parts.join("  ·  ");
  }
}

// --- The screen ----------------------------------------------------------------

async function capabilities(engine, model) {
  const q = new URLSearchParams();
  if (engine) q.set("engine", engine);
  if (model) q.set("model", model);
  const headers = { authorization: `Bearer ${connection.bearer()}` };
  const response = await fetch(`${connection.base()}/v1/speech-to-speech/capabilities${q.toString() ? `?${q}` : ""}`, { headers });
  if (!response.ok) return null;
  return response.json();
}

export function speechToSpeech(container) {
  const id = (name) => `${PREFIX}_${name}`;
  const field = (name, label, control, hint) => h("label", { for: id(name) },
    h("span", { class: "field-label", text: label }),
    hint ? h("small", { class: "hint", text: ` — ${hint}` }) : null,
    control);

  const engine = h("select", { id: id("engine") },
    h("option", { value: "", text: "(the deployment's: nova-sonic)" }),
    h("option", { value: "nova-sonic", text: "nova-sonic · Amazon Nova Sonic on Bedrock" }),
    h("option", { value: "openai-realtime", text: "openai-realtime · OpenAI Realtime" }));
  const model = h("input", { id: id("model"), type: "text", placeholder: "the engine's default", list: id("model_list") });
  const modelList = h("datalist", { id: id("model_list") },
    h("option", { value: "amazon.nova-2-5-sonic" }), h("option", { value: "amazon.nova-2-sonic-v1:0" }),
    h("option", { value: "gpt-realtime-2.1" }));
  const voice = h("select", { id: id("voice") }, h("option", { value: "", text: "(the model's default)" }));
  const turn = h("select", { id: id("turn") }, h("option", { value: "", text: "(the model's default)" }));
  const sensitivity = h("select", { id: id("sensitivity") },
    ...[["", "(the model's default)"], ["high", "high"], ["medium", "medium"], ["low", "low"]].map(([v, t]) => h("option", { value: v, text: t })));
  const overflow = h("select", { id: id("overflow") }, h("option", { value: "", text: "(the model's default)" }));
  const maxTokens = h("input", { id: id("max_tokens"), type: "number", min: 1, step: 1, placeholder: "the model's" });
  const temperature = h("input", { id: id("temperature"), type: "number", min: 0, max: 1, step: 0.1, placeholder: "the model's" });
  const topP = h("input", { id: id("top_p"), type: "number", min: 0.05, max: 1, step: 0.05, placeholder: "the model's" });
  const system = h("textarea", { id: id("system"), rows: 2, text: DEFAULT_SYSTEM });
  const carry = h("input", { id: id("continue"), type: "checkbox", role: "switch" });
  const carryLabel = h("label", {}, carry, " continue the last session");
  const fileInput = h("input", { type: "file", accept: "image/*", hidden: true });
  const picture = h("select", { id: id("picture"), disabled: true },
    h("option", { value: "", text: "Show the model a picture…" }),
    h("option", { value: "file", text: "a file from this computer…" }),
    ...SAMPLE_PICTURES.map(([file, label]) => h("option", { value: file, text: label })));
  const timeTool = h("input", { id: id("time_tool"), type: "checkbox", role: "switch", checked: true });
  const mute = h("input", { id: id("mute"), type: "checkbox", role: "switch" });
  const echo = h("input", { id: id("echo"), type: "checkbox", role: "switch", checked: true });
  const capsLine = h("p", { class: "note" });

  const startButton = h("button", { type: "button", text: "Start talking" });
  const stopButton = h("button", { type: "button", class: "secondary", text: "Stop", disabled: true });
  const turnButton = h("button", { type: "button", class: "secondary", text: "I'm done speaking", hidden: true });
  const status = h("p", { class: "s2s-status", text: "Press Start, then speak." });
  const lines = h("div", { class: "chat s2s-lines" });
  const typed = h("input", { type: "text", placeholder: "or type to the model mid-session, then Enter", disabled: true });

  let caps = null;
  const sampling = [maxTokens, temperature, topP];
  function pictureAllowed() {
    const c = live && live.status !== "ended" ? live.caps : null;
    picture.disabled = !(c && c.supports_image_input);
    picture.title = picture.disabled ? (live && live.status !== "ended" ? "this model takes no pictures" : "start a session first") : "";
  }
  function carryAllowed() {
    const ok = lastHistory.length > 0 && !(caps && caps.supports_history === false);
    carry.disabled = !ok;
    if (!ok) carry.checked = false;
    carryLabel.title = lastHistory.length ? `${lastHistory.length} exchanges from the last session` : "no earlier session yet";
  }
  async function loadCapabilities() {
    caps = await capabilities(engine.value, model.value.trim());
    const voiceWas = voice.value;
    voice.replaceChildren(h("option", { value: "", text: `(the model's default${caps && caps.default_voice_id ? `: ${caps.default_voice_id}` : ""})` }));
    turn.replaceChildren(h("option", { value: "", text: "(the model's default)" }));
    if (!caps) {
      capsLine.textContent = "Could not read the capabilities for this engine and model.";
      return;
    }
    for (const v of caps.voices) {
      voice.append(h("option", { value: v.voice_id, text: `${v.voice_id} · ${v.locale}${v.gender ? ` · ${v.gender}` : ""}${v.polyglot ? " · every language" : ""}` }));
    }
    if ([...voice.options].some((o) => o.value === voiceWas)) voice.value = voiceWas;
    const overflowWas = overflow.value;
    overflow.replaceChildren(h("option", { value: "", text: (caps.context_overflow_modes || []).length ? "(the model's default)" : "(not offered)" }));
    for (const mode of caps.context_overflow_modes || []) {
      overflow.append(h("option", { value: mode, text: { truncate: "truncate · drop the oldest turns", error: "error · end the session" }[mode] || mode }));
    }
    overflow.disabled = !(caps.context_overflow_modes || []).length;
    if ([...overflow.options].some((o) => o.value === overflowWas)) overflow.value = overflowWas;
    for (const input of [temperature, topP]) {
      input.disabled = caps.supports_sampling_parameters === false;
      input.title = input.disabled ? "this model takes no sampling parameters" : "";
    }
    carryAllowed();
    for (const mode of caps.turn_detection_modes || []) {
      turn.append(h("option", { value: mode, text: { server: "server · voice activity", semantic: "semantic · the model judges when you are done", manual: "manual · push to talk" }[mode] || mode }));
    }
    capsLine.textContent =
      `${caps.engine} · ${caps.model}: ${caps.voices.length} voices, sessions up to ${clock(caps.max_session_seconds || 0)}` +
      (caps.idle_timeout_seconds ? `, ends after ${caps.idle_timeout_seconds} s without speech` : "") +
      (caps.supports_tool_use === false ? ", takes no tools" : "") +
      (caps.supports_text_input ? ", takes typed text" : "") +
      (caps.supports_image_input ? ", takes pictures" : "") +
      (caps.supports_sampling_parameters === false ? ", no temperature or top p" : "") + ".";
  }
  engine.onchange = () => {
    // A model from the other engine would be refused; the engine's own
    // default needs no name (gateway 1.45.3).
    if (engine.value === "nova-sonic" && model.value.startsWith("gpt-")) model.value = "";
    if (engine.value === "openai-realtime" && model.value.startsWith("amazon.")) model.value = "";
    loadCapabilities();
  };
  model.onchange = loadCapabilities;

  const ui = {
    transcript() {
      if (!live) return;
      lines.replaceChildren(...live.lines.map((line) => line.note
        ? h("div", { class: `msg ${line.kind === "error" ? "error" : "note"}`, text: line.note })
        : line.image
          ? h("div", { class: "msg user" },
            h("img", { class: "s2s-picture", src: line.image, alt: line.text }),
            h("small", { class: "note", text: `picture: ${line.text}` }))
          : h("div", { class: `msg ${line.role === "user" ? "user" : "assistant"}${line.final ? "" : " preview"}` },
            h("div", { text: line.text }),
            line.typed ? h("small", { class: "note", text: "typed" }) : null)));
      lines.scrollTop = lines.scrollHeight;
    },
    status() {
      if (live) status.textContent = live.statusLine();
    },
    done() {
      startButton.disabled = false;
      stopButton.disabled = true;
      typed.disabled = true;
      turnButton.hidden = true;
      clearInterval(ui.ticker);
      pictureAllowed();
      carryAllowed();
      if (live && live.usage) pane.write("ok", `speech-to-speech session ${live.ended ? live.ended.reason : "closed"}`, JSON.stringify({ session_started: live.info, usage: live.usage, ended: live.ended && { reason: live.ended.reason } }, null, 2));
    },
  };

  startButton.onclick = async () => {
    if (connection.credential() && connection.credential().kind === "run grant") {
      pane.write("warn", "A run grant opens no socket", "Speech to speech takes the API key or a user token with the speech_to_speech capability. Use the API key again, or mint a user token.");
      return;
    }
    startButton.disabled = true;
    stopButton.disabled = false;
    lines.replaceChildren();
    live = new Session({
      engine: engine.value,
      model: model.value.trim(),
      voice_id: voice.value,
      turn_detection: turn.value,
      sensitivity: sensitivity.value,
      context_overflow: overflow.disabled ? "" : overflow.value,
      max_output_tokens: maxTokens.value ? Number(maxTokens.value) : null,
      temperature: temperature.value && !temperature.disabled ? Number(temperature.value) : null,
      top_p: topP.value && !topP.disabled ? Number(topP.value) : null,
      history: carry.checked && !carry.disabled ? lastHistory : [],
      system_prompt: system.value.trim(),
      time_tool: timeTool.checked && !(caps && caps.supports_tool_use === false),
    }, ui);
    live.caps = caps;
    live.muted = mute.checked;
    live.echoGuard = echo.checked;
    live.idleLimit = caps && caps.idle_timeout_seconds;
    turnButton.hidden = turn.value !== "manual";
    pane.reset();
    pane.write("muted", "WS /v1/speech-to-speech — connecting…", "");
    try {
      await live.open();
      typed.disabled = false;
      pictureAllowed();
      ui.ticker = setInterval(() => ui.status(), 1000);
    } catch (error) {
      live.note(`could not start: ${error}${String(error).includes("Permission") || String(error).includes("NotAllowed") ? " — allow the microphone for this page" : ""}`, "error");
      live.status = "ended";
      ui.transcript();
      ui.status();
      ui.done();
    }
  };
  async function sendPicture(blob, label) {
    if (!live || live.status === "ended") return;
    try {
      const { blob: ready, mime } = await prepareImage(blob);
      live.showImage(await blobToBase64(ready), mime, label, URL.createObjectURL(ready));
    } catch (error) {
      live.note(`could not send the picture: ${error}`, "error");
      ui.transcript();
    }
  }
  picture.onchange = async () => {
    const choice = picture.value;
    picture.value = "";
    if (choice === "file") {
      fileInput.click();
    } else if (choice) {
      const label = (SAMPLE_PICTURES.find(([file]) => file === choice) || [choice, choice])[1];
      const response = await fetch(new URL(`../../assets/${choice}`, import.meta.url));
      if (response.ok) sendPicture(await response.blob(), label);
      else if (live) { live.note(`could not load ${choice} (${response.status})`, "error"); ui.transcript(); }
    }
  };
  fileInput.onchange = () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (file) sendPicture(file, file.name);
  };
  stopButton.onclick = () => live && live.stop();
  turnButton.onclick = () => live && live.endTurn();
  mute.onchange = () => { if (live) live.muted = mute.checked; ui.status(); };
  echo.onchange = () => { if (live) live.echoGuard = echo.checked; ui.status(); };
  typed.onkeydown = (e) => {
    if (e.key === "Enter" && live && typed.value.trim()) {
      live.say(typed.value.trim());
      typed.value = "";
    }
  };

  container.append(
    h("div", { class: "grid" }, field("engine", "engine", engine), field("model", "model", model)),
    modelList,
    capsLine,
    h("div", { class: "grid" }, field("voice", "voice", voice), field("turn", "turn detection", turn), field("sensitivity", "sensitivity", sensitivity)),
    field("system", "system prompt", system),
    h("details", {},
      h("summary", { text: "More: context overflow, sampling" }),
      h("div", { class: "grid" },
        field("overflow", "context overflow", overflow, "when the conversation outgrows the context"),
        field("max_tokens", "max output tokens", maxTokens)),
      h("div", { class: "grid" },
        field("temperature", "temperature", temperature, "0 to 1"),
        field("top_p", "top p", topP))),
    h("div", { class: "switches" },
      h("label", {}, timeTool, " get_current_time tool"),
      carryLabel,
      h("label", {}, mute, " mute mic"),
      h("label", {}, echo, " echo guard")),
    h("div", { class: "actions" }, startButton, stopButton, turnButton, picture, fileInput),
    status,
    lines,
    typed,
    h("p", {
      class: "note",
      text:
        "The echo guard sends silence while the model talks, so through speakers it does not hear " +
        "itself. With headphones, turn it off to interrupt by talking over it. A picture goes to " +
        "the model as an image frame, scaled to fit 1024 px; ask about it aloud or by typing. " +
        "Continue sends the last session's exchanges as history. The key goes in " +
        "session.start, since a browser cannot set headers on a WebSocket; tags from Acting as go " +
        "there too. Each session is one cost event when it closes.",
    }),
  );

  // Coming back to the tab mid-session: show the open session again.
  if (live && live.status !== "ended") {
    live.ui = ui;
    ui.ticker = setInterval(() => ui.status(), 1000);
    turnButton.hidden = !live.options.turn_detection || live.options.turn_detection !== "manual";
    startButton.disabled = true;
    stopButton.disabled = false;
    typed.disabled = false;
    ui.transcript();
    ui.status();
  }
  carryAllowed();
  loadCapabilities().then(pictureAllowed);
}
