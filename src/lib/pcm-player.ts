// Plays raw 16-bit mono PCM as it arrives, and keeps it, so a finished
// stream can be offered again as a WAV file.

export interface PlayerState {
  phase: "waiting" | "playing" | "finished" | "stopped";
  /** Seconds of speech received so far. */
  received: number;
  /** Milliseconds from the request to its first audio. */
  firstAudioMs: number | null;
}

// Enough of a lead to ride out a late chunk without an audible gap.
const LEAD_SECONDS = 0.08;

export class PcmPlayer {
  private context: AudioContext | null = null;
  private readonly sources = new Set<AudioBufferSourceNode>();
  private readonly chunks: Uint8Array[] = [];
  /** Half a sample left over: a chunk may end between a sample's two bytes. */
  private odd: number | null = null;
  private playUntil = 0;
  private closed = false;
  private rate = 24_000;
  private state: PlayerState = { phase: "waiting", received: 0, firstAudioMs: null };
  private readonly listeners = new Set<() => void>();

  /** Resolves once the speech has ended, on its own or by Stop. */
  readonly settled = new Promise<void>((resolve) => {
    this.listeners.add(() => {
      if (this.state.phase === "finished" || this.state.phase === "stopped") resolve();
    });
  });

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.state;

  private update(patch: Partial<PlayerState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  start(sampleRate: number) {
    this.rate = sampleRate;
    if (typeof AudioContext === "undefined") return;
    this.context = new AudioContext();
    this.playUntil = 0;
    void this.context.resume();
  }

  push(bytes: Uint8Array, elapsedMs: number) {
    if (this.state.phase === "stopped" || !bytes.length) return;
    let whole = bytes;
    if (this.odd !== null) {
      whole = new Uint8Array(bytes.length + 1);
      whole[0] = this.odd;
      whole.set(bytes, 1);
      this.odd = null;
    }
    if (whole.length % 2) {
      this.odd = whole[whole.length - 1];
      whole = whole.slice(0, -1);
    }
    if (!whole.length) return;
    this.chunks.push(whole);
    this.schedule(whole);
    this.update({
      phase: "playing",
      received: this.state.received + whole.length / 2 / this.rate,
      firstAudioMs: this.state.firstAudioMs ?? elapsedMs,
    });
  }

  private schedule(bytes: Uint8Array) {
    if (!this.context) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const clip = this.context.createBuffer(1, bytes.length / 2, this.rate);
    const channel = clip.getChannelData(0);
    for (let i = 0; i < channel.length; i += 1) channel[i] = view.getInt16(i * 2, true) / 0x8000;
    const source = this.context.createBufferSource();
    source.buffer = clip;
    source.connect(this.context.destination);
    const at = Math.max(this.context.currentTime + LEAD_SECONDS, this.playUntil);
    source.start(at);
    this.playUntil = at + clip.duration;
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      this.settle();
    };
  }

  /** No more audio is coming; what has arrived plays to its end. */
  end() {
    this.closed = true;
    this.settle();
  }

  private settle() {
    if (!this.closed || this.sources.size || this.state.phase === "stopped" || this.state.phase === "finished") return;
    this.update({ phase: "finished" });
    void this.context?.close();
  }

  stop() {
    if (this.state.phase === "stopped" || this.state.phase === "finished") return;
    this.update({ phase: "stopped" });
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
    }
    this.sources.clear();
    void this.context?.close();
  }

  /** Everything received, as a file any player opens; null with none. */
  wav(): Blob | null {
    return this.chunks.length ? wavOf(this.chunks, this.rate) : null;
  }
}

/** Raw 16-bit mono samples behind a 44-byte WAV header. */
export function wavOf(chunks: readonly Uint8Array[], sampleRate: number): Blob {
  const size = chunks.reduce((n, c) => n + c.length, 0);
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  header.setUint32(4, 36 + size, true);
  text(8, "WAVEfmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  text(36, "data");
  header.setUint32(40, size, true);
  return new Blob([header.buffer, ...(chunks as unknown as BlobPart[])], { type: "audio/wav" });
}

export function fromBase64(data: string): Uint8Array {
  const binary = atob(data);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
