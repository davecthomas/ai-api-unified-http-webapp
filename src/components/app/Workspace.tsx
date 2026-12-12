// Request and response side by side, resizable, remembered between visits.
// Where the two would not fit side by side (a phone, or a tablet with the
// sidebar open), they become two views behind a switch, and sending moves to
// the response.
//
// The choice follows the width the workspace actually has, not the screen's,
// so opening or closing the sidebar can change it too.

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useDefaultLayout } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { RequestPane } from "@/components/request/RequestPane";
import { ResponsePanel } from "@/components/response/ResponsePanel";
import { useWidth } from "@/hooks/use-width";
import { useResponse, type Tone } from "@/stores/response";
import { cn } from "@/lib/utils";
import type { EndpointSpec } from "@/endpoints/types";

/** Below this many pixels, a form and a response side by side are each too narrow to use. */
export const SIDE_BY_SIDE_MIN = 720;

export function Workspace({ endpoint }: { endpoint: EndpointSpec }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  return (
    <div ref={ref} className="flex min-h-0 flex-1 flex-col">
      {width === null ? null : width < SIDE_BY_SIDE_MIN ? (
        <Switched key={endpoint.id} endpoint={endpoint} />
      ) : (
        <SideBySide endpoint={endpoint} />
      )}
    </div>
  );
}

function SideBySide({ endpoint }: { endpoint: EndpointSpec }) {
  const layout = useDefaultLayout({ id: "workspace-h", storage: localStorage });
  return (
    <ResizablePanelGroup
      orientation="horizontal"
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={layout.onLayoutChanged}
      className="min-h-0 flex-1"
    >
      <ResizablePanel id="request" defaultSize="56%" minSize="30%">
        <RequestPane key={endpoint.id} endpoint={endpoint} />
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel id="response" defaultSize="44%" minSize="24%">
        <ResponsePanel />
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

type View = "request" | "response";

const DOT: Record<Tone, string> = {
  idle: "bg-muted-foreground",
  pending: "bg-muted-foreground",
  muted: "bg-muted-foreground",
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  err: "bg-rose-500",
};

function Switched({ endpoint }: { endpoint: EndpointSpec }) {
  const [view, setView] = useState<View>("request");
  const [unseen, setUnseen] = useState(false);
  // The subscription below outlives renders, so it reads the view from here.
  const viewRef = useRef<View>("request");
  const tone = useResponse((s) => s.tone);
  const status = useResponse((s) => s.httpStatus);

  const show = (next: View) => {
    viewRef.current = next;
    setView(next);
    if (next === "response") setUnseen(false);
  };

  // A send moves to the response, unless the screen shows its own results
  // (a chat, a live voice session), where it only marks the response unseen.
  const inPlace = Boolean(endpoint.drawsInPlace);
  useEffect(
    () =>
      useResponse.subscribe((s, prev) => {
        const sent = s.request !== null && s.request !== prev.request;
        const refused = s.tone === "err" && prev.tone !== "err" && s.request === null;
        if ((sent || refused) && !inPlace) {
          viewRef.current = "response";
          setView("response");
          setUnseen(false);
        } else if (s.tone !== "idle" && viewRef.current !== "response") setUnseen(true);
      }),
    [inPlace],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b px-3 py-2">
        <div role="tablist" aria-label="Pane" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(["request", "response"] as const).map((v) => {
            const active = view === v;
            return (
              <button
                key={v}
                type="button"
                role="tab"
                id={`tab-${v}`}
                aria-selected={view === v}
                aria-controls={`view-${v}`}
                onClick={() => show(v)}
                className={cn(
                  "flex h-8 items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:h-10",
                  active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v === "request" ? (endpoint.screen ? "Workspace" : "Request") : "Response"}
                {v === "response" && tone === "pending" && (
                  <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="waiting" />
                )}
                {v === "response" && tone !== "pending" && status !== null && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                    <span className={cn("size-1.5 rounded-full", DOT[tone])} aria-hidden />
                    {status}
                  </span>
                )}
                {v === "response" && unseen && <span className="size-2 rounded-full bg-primary" aria-label="new" />}
              </button>
            );
          })}
        </div>
      </div>
      {/* Both stay mounted, so a live session or a half-typed form survives a
          look at the response. */}
      <div id="view-request" role="tabpanel" aria-labelledby="tab-request" hidden={view !== "request"} className="min-h-0 flex-1">
        <RequestPane endpoint={endpoint} switched />
      </div>
      <div id="view-response" role="tabpanel" aria-labelledby="tab-response" hidden={view !== "response"} className="min-h-0 flex-1">
        <ResponsePanel switched />
      </div>
    </div>
  );
}
