// Speech extras: the round trip after a synthesis, and the speech-to-speech
// capabilities drawn as a voice table.

import { useState } from "react";
import { Check, Loader2, RefreshCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/app/DataTable";
import { Note, Section } from "@/components/app/Section";
import { transcribe, wordMatch } from "@/lib/voice";
import type { Body, Values } from "@/endpoints/types";

// Synthesize, then transcribe the clip back and compare: two engines, two
// providers' worth of error, and one number for how much survived.
function RoundTrip({ payload, blob, original }: { payload: Body; blob: Blob; original: string }) {
  const [state, setState] = useState<
    | { phase: "idle" }
    | { phase: "busy" }
    | { phase: "error"; message: string }
    | { phase: "done"; heard: string; engine: string; ms: number; score: number }
  >({ phase: "idle" });

  const run = async () => {
    setState({ phase: "busy" });
    try {
      const artifact = payload.artifact as { mime_type?: string } | undefined;
      const heard = await transcribe(blob, { mime: artifact?.mime_type || blob.type || "audio/mpeg" });
      const body = heard.body as Body | null;
      if (!heard.ok || !body || typeof body !== "object") {
        setState({ phase: "error", message: `HTTP ${heard.status}: ${JSON.stringify(heard.body)}` });
        return;
      }
      const text = String(body.text ?? "");
      setState({
        phase: "done",
        heard: text,
        engine: `${body.engine}${body.model ? ` · ${body.model}` : ""}`,
        ms: heard.ms,
        score: wordMatch(original, text),
      });
    } catch (error) {
      setState({ phase: "error", message: String(error) });
    }
  };

  return (
    <Section
      title="Round trip"
      description="Send the clip to POST /v1/transcriptions and compare what comes back with what was sent."
      actions={
        <Button size="sm" variant="outline" onClick={run} disabled={state.phase === "busy"}>
          {state.phase === "busy" ? <Loader2 className="animate-spin" /> : <RefreshCcw />}
          Transcribe it back
        </Button>
      }
    >
      {state.phase === "error" && <Note tone="warn">{state.message}</Note>}
      {state.phase === "done" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Badge variant={state.score >= 0.9 ? "default" : "secondary"} className="gap-1 text-sm">
              {state.score >= 0.9 ? <Check /> : <X />}
              {Math.round(state.score * 100)}% of the words came back
            </Badge>
            <span className="text-xs text-muted-foreground">
              spoken by {String(payload.engine || "the voice engine")}
              {payload.voice_id ? ` (${payload.voice_id})` : ""}, heard by {state.engine} in {state.ms} ms
            </span>
          </div>
          <dl className="grid grid-cols-[4rem_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-xs font-medium text-muted-foreground">sent</dt>
            <dd>{original}</dd>
            <dt className="text-xs font-medium text-muted-foreground">heard</dt>
            <dd>{state.heard}</dd>
          </dl>
        </div>
      )}
    </Section>
  );
}

export function offerRoundTrip(payload: Body, { blob, values }: { blob?: Blob; mime?: string; values: Values }) {
  if (!blob) return null;
  return <RoundTrip payload={payload} blob={blob} original={String(values.text ?? "")} />;
}

interface Voice {
  voice_id: string;
  locale: string;
  gender?: string;
  polyglot?: boolean;
  other_locales?: string[];
}

export function speechCapabilities(body: Body) {
  const voices = body.voices as Voice[] | undefined;
  if (!voices) return null;
  const features = Object.entries(body).filter(([, v]) => typeof v === "boolean") as [string, boolean][];
  return (
    <Section
      title={`${body.engine} · ${body.model}`}
      description={`${voices.length} voices · input ${(body.input_sample_rates as number[]).join("/")} Hz, output ${(body.output_sample_rates as number[]).join("/")} Hz · context ${Number(body.context_window_length).toLocaleString()} tokens`}
    >
      {features.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {features.map(([k, v]) => (
            <Badge
              key={k}
              variant={v ? "secondary" : "outline"}
              className={v ? "" : "text-muted-foreground line-through decoration-muted-foreground/50"}
            >
              {k.replace(/^supports_/, "").replace(/_/g, " ")}
            </Badge>
          ))}
        </div>
      )}
      <DataTable
        columns={[
          { label: "voice", value: (v: Voice) => <code className="text-xs">{v.voice_id}</code> },
          { label: "locale", value: (v) => v.locale },
          { label: "gender", value: (v) => v.gender || "" },
          { label: "languages", value: (v) => (v.polyglot ? "every language" : (v.other_locales || []).join(", ")) },
        ]}
        rows={voices}
      />
    </Section>
  );
}
