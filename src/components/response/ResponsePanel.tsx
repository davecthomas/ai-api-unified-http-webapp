// The right-hand pane: what the last request did. Everything here is drawn
// from the response store, which the runner, stream readers, media
// downloaders and screens write to.

import { ArrowUpRight, Loader2, Send, TriangleAlert } from "lucide-react";
import { useResponse, type Phase, type Tone } from "@/stores/response";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Kbd } from "@/components/ui/kbd";
import { CopyButton } from "@/components/app/CopyButton";
import { MethodBadge } from "@/components/app/MethodBadge";
import { ChipRow } from "./ChipRow";
import { JsonView } from "./JsonView";
import { RecordPanel } from "./RecordPanel";
import { pretty } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE_TEXT: Record<Tone, string> = {
  idle: "text-muted-foreground",
  pending: "text-muted-foreground",
  muted: "text-muted-foreground",
  ok: "text-emerald-600 dark:text-emerald-400",
  warn: "text-amber-600 dark:text-amber-400",
  err: "text-rose-600 dark:text-rose-400",
};

function StatusPill({ status, ms }: { status: number | null; ms: number | null }) {
  if (status === null) return null;
  const tone =
    status >= 200 && status < 300
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-emerald-500/30"
      : status >= 400 && status < 500
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-500/30"
        : "bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-rose-500/30";
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-md px-2 font-mono text-xs font-semibold ring-1 ring-inset", tone)}>
      {status}
      {ms !== null && <span className="font-normal opacity-75">{ms} ms</span>}
    </span>
  );
}

function PhaseBar({ label, phase }: { label: string; phase: Phase }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-muted-foreground tabular">
          {phase.detail}
          {phase.estimated && " (estimated)"}
        </span>
      </div>
      <Progress value={phase.percent} className={cn("h-1.5", phase.estimated && "opacity-60")} />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="flex size-10 items-center justify-center rounded-full bg-muted">
        <Send className="size-4 text-muted-foreground" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium">No response yet</p>
        <p className="text-xs text-muted-foreground">
          Send the request to see the status, cost, and body here.{" "}
          <span className="max-md:hidden pointer-coarse:hidden">
            <Kbd>⌘</Kbd> <Kbd>↵</Kbd>
          </span>
        </p>
      </div>
    </div>
  );
}

export function ResponsePanel({ switched = false }: { switched?: boolean }) {
  const r = useResponse();
  const idle = r.tone === "idle" && !r.request && !r.extra && !r.body;

  return (
    <Tabs defaultValue="response" className="flex h-full min-h-0 flex-col gap-0">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-4">
        {!switched && <span className="text-sm font-semibold">Response</span>}
        <StatusPill status={r.httpStatus} ms={r.ms} />
        {r.tone === "pending" && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
        <TabsList className="ml-auto h-7 pointer-coarse:h-9">
          <TabsTrigger value="response" className="h-6 px-2 text-xs pointer-coarse:h-8 pointer-coarse:px-3">
            Body
          </TabsTrigger>
          <TabsTrigger value="request" className="h-6 px-2 text-xs pointer-coarse:h-8 pointer-coarse:px-3" disabled={!r.request}>
            Request
          </TabsTrigger>
          <TabsTrigger value="curl" className="h-6 px-2 text-xs pointer-coarse:h-8 pointer-coarse:px-3" disabled={!r.request}>
            cURL
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="response" className="min-h-0 flex-1">
        <div className="h-full overflow-y-auto [scrollbar-gutter:stable] [scrollbar-width:thin]">
          {idle ? (
            <EmptyState />
          ) : (
            <div className="space-y-4 p-4">
              {r.heading && <p className={cn("font-mono text-xs font-medium break-all", TONE_TEXT[r.tone])}>{r.heading}</p>}
              <ChipRow chips={r.chips} />
              {(r.generate || r.transfer) && (
                <div className="space-y-3 rounded-lg border p-3">
                  {r.generate && <PhaseBar label="Generating" phase={r.generate} />}
                  {r.transfer && <PhaseBar label="Downloading" phase={r.transfer} />}
                </div>
              )}
              {r.previews.length > 0 && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
                  {r.previews.map((p) => (
                    // A clip takes the whole row, so its player and caption have room.
                    <figure
                      key={p.id}
                      className={cn("overflow-hidden rounded-lg border bg-muted/30", p.mime.startsWith("audio/") && "col-span-full")}
                    >
                      {p.mime.startsWith("video/") ? (
                        <video src={p.url} controls className="w-full" />
                      ) : p.mime.startsWith("audio/") ? (
                        <audio src={p.url} controls className="w-full p-2" />
                      ) : (
                        <img src={p.url} alt={p.caption} className="w-full" />
                      )}
                      <figcaption className="flex items-center justify-between gap-2 px-2 py-1.5 font-mono text-[11px] text-muted-foreground">
                        <span className="min-w-0 break-words">{p.caption}</span>
                        <a href={p.url} target="_blank" rel="noreferrer" className="shrink-0 hover:text-foreground" aria-label="Open">
                          <ArrowUpRight className="size-3.5" />
                        </a>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {r.extra && <div className="@container space-y-3 rounded-lg border bg-card p-4">{r.extra}</div>}
              {r.hint && (
                <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  <span className="whitespace-pre-wrap">{r.hint}</span>
                </div>
              )}
              {r.record && <RecordPanel key={r.record.requestId ?? ""} record={r.record} />}
              {r.body && (
                <div className="group relative rounded-lg border bg-muted/30">
                  <div className="absolute top-1.5 right-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <CopyButton text={r.body} label="Copy body" />
                  </div>
                  <JsonView text={r.body} className="max-h-none p-3.5 pr-10" />
                </div>
              )}
            </div>
          )}
        </div>
      </TabsContent>

      <TabsContent value="request" className="min-h-0 flex-1">
        <div className="h-full overflow-y-auto [scrollbar-gutter:stable] [scrollbar-width:thin]">
          {r.request && (
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <MethodBadge method={r.request.method} />
                <code className="text-xs break-all">{r.request.path}</code>
              </div>
              {r.request.body ? (
                <div className="group relative rounded-lg border bg-muted/30">
                  <div className="absolute top-1.5 right-1.5">
                    <CopyButton text={pretty(r.request.body)} label="Copy body" />
                  </div>
                  <JsonView text={pretty(r.request.body)} className="p-3.5 pr-10" />
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No body.</p>
              )}
            </div>
          )}
        </div>
      </TabsContent>

      <TabsContent value="curl" className="min-h-0 flex-1">
        <div className="h-full overflow-y-auto [scrollbar-gutter:stable] [scrollbar-width:thin]">
          {r.request && (
            <div className="space-y-2 p-4">
              <p className="text-xs text-muted-foreground">
                The same call from a shell. The key stays <code>$KEY</code>, since a command lands in shell history.
              </p>
              <div className="relative rounded-lg border bg-muted/30">
                <div className="absolute top-1.5 right-1.5">
                  <CopyButton text={r.request.curl} label="Copy command" />
                </div>
                <pre className="p-3.5 pr-10 font-mono text-[12px] leading-relaxed break-all whitespace-pre-wrap">{r.request.curl}</pre>
              </div>
            </div>
          )}
        </div>
      </TabsContent>
    </Tabs>
  );
}
