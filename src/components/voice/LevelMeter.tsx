// A live level from an AnalyserNode, drawn on animation frames straight into
// the bars' heights, so the meter moves at the display's rate without
// re-rendering the screen around it.

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  primary: "bg-primary",
  violet: "bg-violet-500",
  rose: "bg-rose-500",
} as const;

const REST = 12; // percent: a quiet bar still shows

export function LevelMeter({
  analyser,
  bars = 18,
  tone = "primary",
  dimmed = false,
  className,
}: {
  analyser: AnalyserNode | null;
  bars?: number;
  tone?: keyof typeof TONES;
  dimmed?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const rest = () => refs.current.forEach((el) => el && (el.style.height = `${REST}%`));
    if (!analyser) {
      rest();
      return;
    }
    const data = new Uint8Array(analyser.frequencyBinCount);
    // Speech sits in the lower bins: spread the bars over the first half.
    const span = Math.max(1, Math.floor(data.length / 2 / bars));
    let frame = 0;
    const draw = () => {
      analyser.getByteFrequencyData(data);
      for (let i = 0; i < bars; i += 1) {
        let sum = 0;
        for (let j = 0; j < span; j += 1) sum += data[i * span + j] ?? 0;
        const level = sum / span / 255;
        const el = refs.current[i];
        if (el) el.style.height = `${Math.max(REST, Math.min(100, level * 160))}%`;
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      rest();
    };
  }, [analyser, bars]);

  return (
    <div className={cn("flex h-7 items-center gap-[3px]", className)} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={cn(
            "w-[3px] rounded-full transition-[height,opacity] duration-75",
            TONES[tone],
            dimmed || !analyser ? "opacity-25" : "opacity-90",
          )}
          style={{ height: `${REST}%` }}
        />
      ))}
    </div>
  );
}
