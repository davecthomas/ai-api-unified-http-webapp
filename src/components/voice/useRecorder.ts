// A microphone recording, as the browser encodes it: audio/webm;codecs=opus
// in Chrome and Firefox, audio/mp4 in Safari. The gateway takes either as is.
// An analyser on the same stream drives a level meter, so a silent or wrong
// microphone shows before the clip is sent.

import { useCallback, useEffect, useRef, useState } from "react";

export interface Clip {
  blob: Blob;
  mime: string;
  seconds: number | null;
  name?: string;
}

interface Live {
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  started: number;
  audio: AudioContext;
  timer: ReturnType<typeof setInterval>;
}

export function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const live = useRef<Live | null>(null);

  const release = useCallback(() => {
    const l = live.current;
    if (!l) return;
    clearInterval(l.timer);
    l.stream.getTracks().forEach((t) => t.stop());
    if (l.audio.state !== "closed") void l.audio.close();
    live.current = null;
    setRecording(false);
    setAnalyser(null);
  }, []);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const audio = new AudioContext();
    const node = audio.createAnalyser();
    node.fftSize = 512;
    audio.createMediaStreamSource(stream).connect(node);
    const started = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - started) / 1000), 200);
    live.current = { stream, recorder, chunks, started, audio, timer };
    recorder.start();
    setElapsed(0);
    setAnalyser(node);
    setRecording(true);
  }, []);

  const stop = useCallback(
    () =>
      new Promise<Clip | null>((resolve) => {
        const l = live.current;
        if (!l) return resolve(null);
        l.recorder.onstop = () => {
          const mime = l.recorder.mimeType || "audio/webm";
          const seconds = (performance.now() - l.started) / 1000;
          release();
          resolve({ blob: new Blob(l.chunks, { type: mime }), mime, seconds });
        };
        l.recorder.stop();
      }),
    [release],
  );

  // Leaving the screen mid-recording lets go of the microphone.
  useEffect(() => release, [release]);

  return { recording, elapsed, analyser, start, stop };
}
