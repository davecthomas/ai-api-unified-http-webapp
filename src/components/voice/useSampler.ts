// One voice sample at a time: play it, or stop the one playing.

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { previewVoice, type VoiceQuery } from "@/lib/voice";
import { failureLine } from "@/lib/errors";
import type { Choice } from "@/endpoints/types";

export function useSampler(query: VoiceQuery) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  // A sample does not outlive the picker it was played from.
  useEffect(() => () => audio.current?.pause(), []);

  const stop = () => {
    audio.current?.pause();
    setPlaying(null);
  };
  const play = async (voice: Choice) => {
    if (playing === voice.value) return stop();
    stop();
    setLoading(voice.value);
    try {
      const url = await previewVoice(voice.value, voice.label, query);
      const el = new Audio(url);
      audio.current = el;
      el.onended = () => setPlaying(null);
      setPlaying(voice.value);
      await el.play();
    } catch (error) {
      toast.error(`Could not play ${voice.label}`, { description: failureLine(error) });
      setPlaying(null);
    } finally {
      setLoading(null);
    }
  };
  return { play, playing, loading };
}
