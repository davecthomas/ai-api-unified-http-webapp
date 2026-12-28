// What a transcription heard, drawn in the response pane: the text first,
// then who heard it and the engines that failed before it.

import { Quote } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/app/CopyButton";
import { DataTable } from "@/components/app/DataTable";
import { Note } from "@/components/app/Section";
import type { Body } from "@/endpoints/types";

interface Attempt {
  engine: string;
  reason?: string;
  error?: string;
}

export function TranscriptResult({ body }: { body: Body }) {
  const text = typeof body.text === "string" ? body.text : "";
  const attempts = Array.isArray(body.attempts) ? (body.attempts as Attempt[]) : [];
  const priced = body.usd_cost !== undefined && body.usd_cost !== null;
  return (
    <div className="space-y-3">
      <div className="group relative rounded-xl border bg-gradient-to-br from-primary/5 to-transparent p-4">
        <Quote className="absolute top-3 left-3 size-4 text-primary/40" />
        <p className="pl-6 text-base leading-relaxed">{text || <span className="text-muted-foreground">(nothing heard)</span>}</p>
        {text && (
          <span className="absolute top-2 right-2 opacity-0 transition-opacity group-hover:opacity-100">
            <CopyButton text={text} label="Copy transcript" />
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="secondary" className="font-mono">
          {String(body.engine ?? "?")}
          {body.model ? ` · ${String(body.model)}` : ""}
        </Badge>
        {body.language ? <Badge variant="outline">language {String(body.language)}</Badge> : null}
        {body.audio_seconds ? <Badge variant="outline">{String(body.audio_seconds)} s of audio</Badge> : null}
        {body.audio_input_tokens ? <Badge variant="outline">{String(body.audio_input_tokens)} audio tokens</Badge> : null}
      </div>
      {attempts.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium">Failed first, in order</p>
          <DataTable
            columns={[
              { label: "Engine", value: (a: Attempt) => <span className="font-mono">{a.engine}</span> },
              { label: "Why", value: (a: Attempt) => a.reason || a.error || "?" },
            ]}
            rows={attempts}
          />
        </div>
      )}
      {!priced && (
        <Note>
          The gateway sent no cost for this transcript, so it is unknown, not free. From gateway 3.10.0 most transcripts have one.
        </Note>
      )}
    </div>
  );
}
