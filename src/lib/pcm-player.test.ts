import { fromBase64, PcmPlayer, wavOf } from "./pcm-player";

// jsdom has no AudioContext, so these cover what is kept, not what is heard.
describe("the PCM player", () => {
  it("rejoins a sample split across two chunks", async () => {
    const player = new PcmPlayer();
    player.start(24_000);
    player.push(Uint8Array.of(1, 2, 3), 310);
    player.push(Uint8Array.of(4), 350);
    expect(player.snapshot()).toMatchObject({ phase: "playing", firstAudioMs: 310, received: 2 / 24_000 });
    expect(player.wav()!.size).toBe(44 + 4);
  });

  it("keeps nothing that arrives after Stop, and stays stopped", () => {
    const player = new PcmPlayer();
    player.start(24_000);
    player.push(Uint8Array.of(1, 2), 100);
    player.stop();
    player.push(Uint8Array.of(3, 4), 200);
    player.end();
    expect(player.snapshot().phase).toBe("stopped");
    expect(player.wav()!.size).toBe(44 + 2);
  });

  it("finishes once the last clip has played, and has no file with no audio", () => {
    const player = new PcmPlayer();
    player.start(24_000);
    player.end();
    expect(player.snapshot().phase).toBe("finished");
    expect(player.wav()).toBeNull();
  });

  it("writes a header with the sample rate and the data size", async () => {
    const bytes = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(wavOf([Uint8Array.of(1, 2), Uint8Array.of(3, 4)], 16_000));
    });
    const view = new DataView(bytes);
    expect(String.fromCharCode(...new Uint8Array(bytes, 0, 4))).toBe("RIFF");
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(40, true)).toBe(4);
  });

  it("decodes base64 to bytes", () => {
    expect([...fromBase64("AQL/")]).toEqual([1, 2, 255]);
  });
});
