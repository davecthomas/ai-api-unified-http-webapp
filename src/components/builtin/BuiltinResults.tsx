// What a call's built-in tools did: how often each ran and what that cost,
// the pages the answer cites, and each run's input, output, and files.
//
// All of it comes from the open web or a provider's sandbox, so it is shown
// as text. React escapes it; a link is drawn only for http and https; a file
// is drawn as an image only for the raster image types.

import type { ReactNode } from "react";
import { ChevronRight, CircleCheck, CircleX, ExternalLink, FileDown, Link2 } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { fileUrl, kindLabel, resultsOf, safeHref, type ToolCallRecord, type ToolFile, type ToolResults } from "@/lib/builtin-tools";
import { usd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { iconFor } from "./model-tools";

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// The input's most telling value, for the collapsed line: a query, a URL, code.
function gist(input: Record<string, unknown>): string {
  for (const key of ["query", "url", "q", "code", "command", "prompt"]) if (typeof input[key] === "string") return String(input[key]);
  const first = Object.values(input).find((v) => typeof v === "string");
  return first ? String(first) : Object.keys(input).length ? JSON.stringify(input) : "";
}

function File({ file }: { file: ToolFile }) {
  const inline = fileUrl(file);
  const name = file.name || file.file_id || "file";
  if (inline?.image) {
    return (
      <figure className="space-y-1">
        <img src={inline.href} alt={file.name || "an image the tool returned"} className="max-h-72 rounded-md border object-contain" />
        <figcaption className="font-mono text-[10.5px] text-muted-foreground">{file.mime_type}</figcaption>
      </figure>
    );
  }
  if (inline) {
    return (
      <a
        href={inline.href}
        download={file.name || "tool-output"}
        className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
      >
        <FileDown className="size-3.5" />
        {name} <span className="font-mono text-[10.5px] text-muted-foreground">{file.mime_type}</span>
      </a>
    );
  }
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-mono">{name}</span> stays with the provider
      {file.container_id ? (
        <>
          {" "}
          in sandbox <span className="font-mono">{file.container_id}</span>
        </>
      ) : null}
      . The gateway doesn't download it.
    </p>
  );
}

function Call({ call }: { call: ToolCallRecord }) {
  const Icon = iconFor(call.kind);
  const line = gist(call.input || {});
  return (
    <Collapsible className="group/call rounded-md border bg-background/50">
      <CollapsibleTrigger className="flex w-full min-w-0 items-center gap-2 px-2.5 py-1.5 text-left text-xs">
        <ChevronRight className="size-3 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/call:rotate-90" />
        <Icon className="size-3.5 shrink-0 text-primary" />
        <span className="shrink-0 font-medium">{kindLabel(call.kind)}</span>
        {call.ok ? (
          <CircleCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="ran" />
        ) : (
          <CircleX className="size-3.5 shrink-0 text-destructive" aria-label="failed" />
        )}
        <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">{line}</span>
        {call.files?.length ? (
          <span className="ml-auto shrink-0 text-[10.5px] text-muted-foreground">{call.files.length} file(s)</span>
        ) : null}
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-2 border-t px-2.5 py-2">
        <div>
          <p className="text-[10.5px] tracking-wide text-muted-foreground uppercase">Input</p>
          <pre className="max-h-48 overflow-auto font-mono text-[11px] whitespace-pre-wrap">
            {JSON.stringify(call.input ?? {}, null, 2)}
          </pre>
        </div>
        {call.output ? (
          <div>
            <p className="text-[10.5px] tracking-wide text-muted-foreground uppercase">Output</p>
            <pre className="max-h-60 overflow-auto font-mono text-[11px] whitespace-pre-wrap">{call.output}</pre>
          </div>
        ) : null}
        {call.files?.length ? (
          <div className="space-y-1.5">
            <p className="text-[10.5px] tracking-wide text-muted-foreground uppercase">Files</p>
            {call.files.map((file, i) => (
              <File key={`${file.file_id ?? file.name ?? "f"}-${i}`} file={file} />
            ))}
          </div>
        ) : null}
        {call.id ? <p className="font-mono text-[10.5px] text-muted-foreground">{call.id}</p> : null}
      </CollapsibleContent>
    </Collapsible>
  );
}

const has = (value: unknown) => value !== null && value !== undefined;

// What the tools cost, read from builtin_tool_usd and usd_cost together. A
// null fee means no fee applied, or the gateway could not price it; a null
// usd_cost says which.
function FeeNote({ fee, cost }: { fee: ToolResults["fee"]; cost: ToolResults["cost"] }) {
  let note: ReactNode = null;
  let warn = false;
  if (has(fee) && has(cost))
    note = (
      <>
        fee <span className="font-mono text-foreground">{usd(fee)}</span>, inside the cost
      </>
    );
  else if (has(fee) && cost === null) {
    warn = true;
    note = (
      <>
        fee <span className="font-mono">{usd(fee)}</span>; the call's cost is unknown, since the model has no price
      </>
    );
  } else if (has(cost)) note = "no tool fee";
  else if (cost === null) {
    warn = true;
    note = "not priced, so the call's cost is unknown";
  }
  if (!note) return null;
  return (
    <span
      className={cn("ml-auto text-[11px]", warn ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}
      title="builtin_tool_usd: the tools' fee, part of usd_cost"
    >
      {note}
    </span>
  );
}

export function BuiltinResults({ body, className }: { body: unknown; className?: string }) {
  const results = resultsOf(body);
  if (!results) return null;
  const { uses, sources, calls, fee, cost } = results;
  const ran = Object.entries(uses);
  return (
    <section className={cn("space-y-2.5 rounded-lg border border-input bg-card/40 p-3", className)} aria-label="Built-in tools">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12.5px] font-medium">Built-in tools</span>
        {ran.map(([kind, n]) => {
          const Icon = iconFor(kind);
          return (
            <span key={kind} className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px]">
              <Icon className="size-3" />
              {kindLabel(kind)} ×{n}
            </span>
          );
        })}
        {ran.length > 0 && <FeeNote fee={fee} cost={cost} />}
      </div>

      {sources.length > 0 && (
        <div className="space-y-1">
          <p className="text-[10.5px] tracking-wide text-muted-foreground uppercase">Sources</p>
          <ol className="space-y-1">
            {sources.map((source, i) => {
              const href = safeHref(source.url);
              const title = source.title || host(source.url);
              return (
                <li key={`${source.url}-${i}`} className="flex min-w-0 items-baseline gap-1.5 text-xs">
                  <span className="w-4 shrink-0 text-right font-mono text-[10.5px] text-muted-foreground">{i + 1}</span>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="group/src inline-flex min-w-0 items-baseline gap-1 text-primary hover:underline"
                    >
                      <span className="truncate">{title}</span>
                      <ExternalLink className="size-3 shrink-0 self-center opacity-60" />
                    </a>
                  ) : (
                    <span className="inline-flex min-w-0 items-baseline gap-1">
                      <Link2 className="size-3 shrink-0 self-center text-muted-foreground" />
                      <span className="truncate">{title}</span>
                    </span>
                  )}
                  <span className="min-w-0 truncate font-mono text-[10.5px] text-muted-foreground">{host(source.url)}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {calls.length > 0 && (
        <div className="space-y-1">
          <p className="text-[10.5px] tracking-wide text-muted-foreground uppercase">Runs</p>
          <div className="space-y-1">
            {calls.map((call, i) => (
              <Call key={`${call.id ?? call.kind}-${i}`} call={call} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
