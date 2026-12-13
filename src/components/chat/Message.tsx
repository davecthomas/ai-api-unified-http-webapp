// One transcript entry: your messages on the right, the assistant's on the
// left, and tool traffic as compact cards between them.

import { Brain, ChevronRight, CircleAlert, CornerDownRight, Paperclip, Sparkles, Wrench } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Markdown } from "@/components/app/Markdown";
import { ChipRow } from "@/components/response/ChipRow";
import { BuiltinResults } from "@/components/builtin/BuiltinResults";
import { kindLabel } from "@/lib/builtin-tools";
import { cn } from "@/lib/utils";
import type { Entry } from "./session";

function Typing() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="waiting for the first chunk">
      {["[animation-delay:0ms]", "[animation-delay:150ms]", "[animation-delay:300ms]"].map((delay) => (
        <span key={delay} className={cn("size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-duration:900ms]", delay)} />
      ))}
    </span>
  );
}

function Thinking({ text, live }: { text: string; live?: boolean }) {
  return (
    <Collapsible defaultOpen={live} className="group/think mb-2 rounded-lg border border-dashed bg-background/40">
      <CollapsibleTrigger className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-[11.5px] font-medium text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3 transition-transform group-data-[state=open]/think:rotate-90" />
        <Brain className="size-3.5" />
        Thinking
        <span className="font-mono font-normal opacity-70">{text.length.toLocaleString()} chars</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p className="max-h-60 overflow-y-auto border-t border-dashed px-2.5 py-2 text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground italic">
          {text}
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}

function Json({ value }: { value: unknown }) {
  return (
    <code className="block font-mono text-[11.5px] leading-relaxed break-all whitespace-pre-wrap text-foreground/85">
      {JSON.stringify(value)}
    </code>
  );
}

export function Message({ entry }: { entry: Entry }) {
  if (entry.kind === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] space-y-1.5">
          <div className="rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-[13.5px] leading-relaxed whitespace-pre-wrap text-primary-foreground shadow-sm">
            {entry.text}
          </div>
          {entry.files.length > 0 && (
            <div className="flex flex-wrap justify-end gap-1">
              {entry.files.map((name, i) => (
                <span
                  key={`${name}-${i}`}
                  className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground"
                >
                  <Paperclip className="size-3" />
                  {name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (entry.kind === "assistant") {
    return (
      <div className="flex gap-2.5">
        <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
          <Sparkles className="size-3.5" />
        </div>
        <div className="min-w-0 max-w-[85%] space-y-1.5">
          <div className="rounded-2xl rounded-tl-md border bg-muted/50 px-3.5 py-2 text-[13.5px] leading-relaxed">
            {entry.thinking && <Thinking text={entry.thinking} live={entry.live} />}
            {entry.text ? (
              <div>
                <Markdown text={entry.text} />
                {entry.live && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-primary/70" />}
              </div>
            ) : entry.live ? (
              <Typing />
            ) : (
              <p className="text-muted-foreground italic">(no text)</p>
            )}
          </div>
          {entry.cutOff && (
            <p className="text-[11.5px] text-amber-700 dark:text-amber-400">
              Cut off: the stream failed after this text. It didn't join the history, and your message is still in the box to send again.
            </p>
          )}
          {entry.tools && <BuiltinResults body={entry.tools} />}
          {entry.chips.length > 0 && <ChipRow chips={entry.chips} className="gap-1" />}
        </div>
      </div>
    );
  }

  if (entry.kind === "tool_call" || entry.kind === "tool_result") {
    const call = entry.kind === "tool_call";
    const failed = !call && entry.is_error;
    return (
      <div className="ml-9.5 max-w-[85%]">
        <div
          className={cn(
            "rounded-lg border px-3 py-2",
            call
              ? "border-sky-500/30 bg-sky-500/5"
              : failed
                ? "border-rose-500/40 bg-rose-500/5"
                : "border-emerald-500/30 bg-emerald-500/5",
          )}
        >
          <div className="mb-1 flex items-center gap-1.5 text-[11.5px]">
            {call ? (
              <Wrench className="size-3.5 text-sky-600 dark:text-sky-400" />
            ) : (
              <CornerDownRight
                className={cn("size-3.5", failed ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400")}
              />
            )}
            <span className="font-medium text-muted-foreground">
              {call
                ? entry.builtin
                  ? `${kindLabel(entry.builtin)} request, for you to run`
                  : "tool call"
                : `result from ${entry.by === "page" ? "this page" : "you"}`}
            </span>
            <span className="font-mono font-semibold">{entry.name}</span>
            {failed && <span className="rounded bg-rose-500/15 px-1 font-mono text-[10px] text-rose-700 dark:text-rose-300">is_error</span>}
          </div>
          <Json value={call ? entry.input : entry.result} />
        </div>
      </div>
    );
  }

  if (entry.kind === "error") {
    return (
      <div className="space-y-1.5">
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          <CircleAlert className="mt-px size-3.5 shrink-0" />
          <span className="font-mono break-all">{entry.text}</span>
        </div>
        {entry.tools && <BuiltinResults body={entry.tools} />}
      </div>
    );
  }

  return <p className="text-center text-xs text-muted-foreground">{entry.text}</p>;
}
