// The left-hand pane: the request. A declared endpoint gets the generic form
// and a Send button. A screen that is more than one request (a chat, a live
// voice session, a comparison) draws itself.

import { Suspense, useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, Send, Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EndpointForm } from "./EndpointForm";
import { run } from "@/lib/runner";
import { generate } from "@/lib/generate";
import { useForms } from "@/stores/forms";
import { useApplies } from "@/components/pickers/useChoices";
import { cn } from "@/lib/utils";
import type { EndpointSpec, FieldSpec } from "@/endpoints/types";

const NO_FIELD: FieldSpec = { name: "", type: "text" };

export function RequestPane({ endpoint, switched = false }: { endpoint: EndpointSpec; switched?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const resetForm = useForms((s) => s.resetForm);
  const Screen = endpoint.screen;
  // A sample goes into one field, so there is none to write while the form leaves that field out.
  const writes = useApplies(endpoint, endpoint.fields?.find((f) => f.name === endpoint.generate?.field) ?? NO_FIELD);

  const running = useRef<AbortController | null>(null);

  const send = async () => {
    if (busy || Screen) return;
    setBusy(true);
    running.current = new AbortController();
    try {
      await run(endpoint, running.current);
    } finally {
      setBusy(false);
    }
  };

  // ⌘↵ / Ctrl+↵ sends from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void send();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex h-11 shrink-0 items-center gap-2 border-b px-4", switched && Screen && "hidden")}>
        {!switched && <span className="text-sm font-semibold">{Screen ? "Workspace" : "Request"}</span>}
        {!Screen && (
          <div className="ml-auto flex items-center gap-1.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Reset form" onClick={() => resetForm(endpoint.id)}>
                  <RotateCcw />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Reset to the defaults</TooltipContent>
            </Tooltip>
            {endpoint.generate && writes && (
              <Button
                variant="outline"
                size="sm"
                disabled={writing}
                onClick={async () => {
                  setWriting(true);
                  try {
                    await generate(endpoint.id, endpoint.generate!);
                  } finally {
                    setWriting(false);
                  }
                }}
              >
                {writing ? <Loader2 className="animate-spin" /> : <Sparkles />}
                Sample {endpoint.generate.field}
              </Button>
            )}
            {busy && (
              <Button variant="outline" size="sm" onClick={() => running.current?.abort()}>
                <Square />
                Stop
              </Button>
            )}
            <Button size="sm" onClick={send} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Send />}
              Send
              <Kbd className="ml-1 bg-primary-foreground/15 text-primary-foreground max-md:hidden pointer-coarse:hidden">⌘↵</Kbd>
            </Button>
          </div>
        )}
      </div>
      {/* A plain scroller rather than ScrollArea: a screen may fill the pane
          (h-full), which Radix's viewport wrapper would not let it do. */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5 [scrollbar-gutter:stable] [scrollbar-width:thin] max-sm:p-4">
        {Screen ? (
          <Suspense fallback={<ScreenSkeleton />}>
            <Screen endpoint={endpoint} />
          </Suspense>
        ) : (
          <EndpointForm endpoint={endpoint} />
        )}
      </div>
    </div>
  );
}

function ScreenSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 gap-4">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
      <Skeleton className="h-64" />
      <Skeleton className="h-20" />
    </div>
  );
}
