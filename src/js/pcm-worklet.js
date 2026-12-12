// Microphone capture for the speech-to-speech socket, run on the audio thread.
//
// The gateway takes 16-bit signed little-endian mono PCM at the session's
// input rate, about 32 ms per binary frame. The browser captures at its own
// rate (usually 48 kHz), so this resamples by averaging each output sample's
// window of input samples, a crude low-pass that is plenty for speech, and
// posts one frame's worth of Int16 samples at a time.
//
// It posts frames even when the microphone gives nothing: the model's clock
// runs on incoming audio, so silence has to keep flowing for the whole
// session. Muting and the echo guard happen on the main thread, which
// replaces a frame's samples with zeros before sending it.

class PcmCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { targetRate = 16000, frameSamples = 512 } = options.processorOptions || {};
    this.ratio = sampleRate / targetRate; // sampleRate is the context's, a global here
    this.frame = new Int16Array(frameSamples);
    this.filled = 0;
    this.carry = 0; // fractional position into the next input block
    this.sum = 0;
    this.count = 0;
  }

  push(value) {
    const s = Math.max(-1, Math.min(1, value));
    this.frame[this.filled] = s < 0 ? s * 0x8000 : s * 0x7fff;
    this.filled += 1;
    if (this.filled === this.frame.length) {
      this.port.postMessage(this.frame.buffer.slice(0));
      this.filled = 0;
    }
  }

  process(inputs) {
    const channel = (inputs[0] && inputs[0][0]) || new Float32Array(128);
    for (let i = 0; i < channel.length; i += 1) {
      this.sum += channel[i];
      this.count += 1;
      this.carry += 1;
      if (this.carry >= this.ratio) {
        this.push(this.sum / this.count);
        this.carry -= this.ratio;
        this.sum = 0;
        this.count = 0;
      }
    }
    return true;
  }
}

registerProcessor("pcm-capture", PcmCapture);
