// A live conversation as bubbles: what you said on the right and the model on
// the left. Previews stay faded until the spoken text replaces them, and the
// session's own notes sit between turns. It sticks to the bottom while you are
// there, and stays put when you scroll up to read.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { AlertCircle, AudioLines, Keyboard, UserRound, Wrench } from "lucide-react";
import type { Line } from "@/lib/realtime";
import { cn } from "@/lib/utils";

function Avatar({ role }: { role: "user" | "assistant" }) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full",
        role === "user" ? "bg-primary/15 text-primary" : "bg-violet-500/15 text-violet-600 dark:text-violet-300",
      )}
    >
      {role === "user" ? <UserRound className="size-3.5" /> : <AudioLines className="size-3.5" />}
    </span>
  );
}

function Bubble({ line }: { line: Line }) {
  if (line.kind === "note") {
    if (line.tone === "error") {
      return (
        <div className="mx-auto flex max-w-[90%] items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="mt-px size-3.5 shrink-0" />
          <span className="break-words">{line.text}</span>
        </div>
      );
    }
    if (line.tone === "tool") {
      return (
        <div className="mx-auto flex max-w-[90%] items-start gap-2 rounded-lg border border-dashed px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
          <Wrench className="mt-px size-3 shrink-0" />
          <span className="break-all">{line.text}</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        <span className="max-w-[80%] text-center">{line.text}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
    );
  }

  if (line.kind === "image") {
    return (
      <div className="flex flex-row-reverse items-end gap-2">
        <Avatar role="user" />
        <figure className="max-w-[70%] overflow-hidden rounded-2xl rounded-br-md border bg-card">
          <img src={line.url} alt={line.label} className="max-h-44 w-full object-cover" />
          <figcaption className="px-3 py-1.5 text-[11px] text-muted-foreground">picture: {line.label}</figcaption>
        </figure>
      </div>
    );
  }

  const user = line.role === "user";
  return (
    <div className={cn("flex items-end gap-2", user && "flex-row-reverse")}>
      <Avatar role={line.role} />
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap",
          user ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted",
          !line.final && "opacity-60",
        )}
      >
        {line.text}
        {!line.final && <span className="ml-1 inline-block size-1.5 animate-pulse rounded-full bg-current align-middle" />}
        {line.typed && (
          <span className="mt-1 flex items-center gap-1 text-[10px] opacity-70">
            <Keyboard className="size-3" /> typed
          </span>
        )}
      </div>
    </div>
  );
}

export function Transcript({ lines, empty, className }: { lines: Line[]; empty: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onScroll = () => {
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  return (
    <div ref={box} className={cn("overflow-y-auto overscroll-contain", className)} role="log" aria-live="polite">
      {lines.length ? (
        <div className="flex flex-col gap-3 p-4">
          {lines.map((line) => (
            <Bubble key={line.id} line={line} />
          ))}
        </div>
      ) : (
        <div className="flex h-full min-h-48 items-center justify-center p-6 text-center text-sm text-muted-foreground">{empty}</div>
      )}
    </div>
  );
}
