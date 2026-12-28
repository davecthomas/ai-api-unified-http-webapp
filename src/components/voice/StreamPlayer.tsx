// Speech while it is still being made: how soon it began, how much has come,
// and a way to stop. Stopping closes the connection, which stops the provider.

import { useSyncExternalStore } from "react";
import { AudioLines, Loader2, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PcmPlayer, PlayerState } from "@/lib/pcm-player";
import { cn } from "@/lib/utils";

const PHASE: Record<PlayerState["phase"], string> = {
  waiting: "Waiting for the first audio",
  playing: "Speaking",
  finished: "Finished speaking",
  stopped: "Stopped",
};

export function StreamPlayer({
  player,
  voices,
  cutOff = false,
  onStop,
}: {
  player: PcmPlayer;
  voices: string;
  /** The speech ended before its text did. */
  cutOff?: boolean;
  onStop: () => void;
}) {
  const { phase, received, firstAudioMs } = useSyncExternalStore(player.subscribe, player.snapshot);
  const live = phase === "waiting" || phase === "playing";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          phase === "playing" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        {phase === "waiting" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <AudioLines className={cn("size-4", phase === "playing" && "animate-pulse")} />
        )}
      </span>
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-sm font-medium">{PHASE[phase]}</p>
        {cutOff && <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Cut off: this is not the whole text</p>}
        <p className="text-xs break-words text-muted-foreground">
          {[
            voices,
            firstAudioMs === null ? "" : `first audio after ${firstAudioMs.toLocaleString()} ms`,
            received ? `${received.toFixed(1)} s received` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      {live && (
        <Button variant="outline" size="sm" onClick={onStop}>
          <Square /> Stop
        </Button>
      )}
    </div>
  );
}
