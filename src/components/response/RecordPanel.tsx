// The gateway's record of the request, under the answer: its id to quote or
// look up, and every provider call it made with what each cost. A failed
// request has one too, which is where its cost shows.

import { ChevronRight, Fingerprint } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CopyButton } from "@/components/app/CopyButton";
import { DataTable, type Column } from "@/components/app/DataTable";
import { Note } from "@/components/app/Section";
import { usd } from "@/lib/format";
import { callCost, type RequestCall, type RequestRecord } from "@/lib/request-record";

function Cost({ call }: { call: RequestCall }) {
  const { usd: price, state } = callCost(call);
  if (state === "priced")
    return (
      <>
        {usd(price)}
        {call.estimated && (
          <span
            className="block text-[10.5px] text-amber-600 dark:text-amber-400"
            title="The provider did not report its tokens in full, so the library estimated them"
          >
            estimated
          </span>
        )}
        {(call.unpriced_requests ?? 0) > 0 && (
          <span className="block text-[10.5px] text-amber-600 dark:text-amber-400">+{call.unpriced_requests} unknown</span>
        )}
      </>
    );
  if (state === "free") return <span className="text-muted-foreground">not billed</span>;
  return <span className="text-amber-600 dark:text-amber-400">unknown</span>;
}

const COLUMNS: Column<RequestCall>[] = [
  {
    label: "call",
    value: (c) => (
      <span className="flex flex-col gap-0.5 whitespace-normal">
        <span className="font-mono text-xs [overflow-wrap:anywhere]">
          {[c.provider_engine, c.model].filter(Boolean).join(" · ") || "?"}
        </span>
        {c.provider_reported_model && c.provider_reported_model !== c.model && (
          <span className="font-mono text-[10.5px] [overflow-wrap:anywhere] text-muted-foreground">
            answered as {c.provider_reported_model}
          </span>
        )}
        <span className="flex flex-wrap gap-1">
          {c.role === "classifier" && (
            <Badge variant="outline" className="text-[10px]">
              router's classifier
            </Badge>
          )}
          {c.served && (
            <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-700 dark:text-emerald-300">
              answered
            </Badge>
          )}
          {c.outcome === "error" && (
            <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-300">
              {c.fallback_reason?.replaceAll("_", " ") || c.error_type || "failed"}
            </Badge>
          )}
        </span>
      </span>
    ),
  },
  {
    label: "tokens",
    value: (c) => (c.input_tokens || c.output_tokens ? `${c.input_tokens ?? 0} → ${c.output_tokens ?? 0}` : "—"),
    numeric: true,
  },
  { label: "ms", value: (c) => (typeof c.elapsed_ms === "number" ? Math.round(c.elapsed_ms).toLocaleString() : "—"), numeric: true },
  { label: "cost", value: (c) => <Cost call={c} />, numeric: true },
];

function Fact({ name, value }: { name: string; value: string | null }) {
  if (!value) return null;
  return (
    <>
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="font-mono [overflow-wrap:anywhere]">{value}</dd>
    </>
  );
}

/** Key it by request id, so each request opens or folds by what it holds. */
export function RecordPanel({ record }: { record: RequestRecord }) {
  const { calls, requestId, listed } = record;
  const summary = !listed ? "" : calls.length ? `${calls.length} provider call${calls.length === 1 ? "" : "s"}` : "no provider call";
  const open = calls.length > 1 || calls.some((c) => c.outcome === "error");
  return (
    <Collapsible defaultOpen={open} className="group/record rounded-lg border bg-card/40">
      <div className="flex items-center gap-1 pr-1.5">
        <CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left text-xs font-medium">
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/record:rotate-90" />
          <Fingerprint className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="shrink-0">Request record</span>
          <span className="truncate font-normal text-muted-foreground">
            {summary}
            {summary && requestId && " · "}
            {requestId && <span className="font-mono">{requestId}</span>}
          </span>
        </CollapsibleTrigger>
        {requestId && <CopyButton text={requestId} label="Copy request id" />}
      </div>
      <CollapsibleContent className="space-y-3 border-t p-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <Fact name="request id" value={requestId} />
          <Fact name="provider's id" value={record.responseId} />
          <Fact name="model named" value={record.reportedModel} />
          <Fact name="library time" value={record.elapsedMs === null ? null : `${Math.round(record.elapsedMs).toLocaleString()} ms`} />
        </dl>
        {calls.length > 0 && <DataTable columns={COLUMNS} rows={calls} />}
        <Note>The id is request_id in the request's event in the gateway's cost file, and in its X-Request-Id header.</Note>
      </CollapsibleContent>
    </Collapsible>
  );
}
