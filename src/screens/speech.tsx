// Speech extras: the round trip after a synthesis, the voice catalogue's
// models and capabilities, and the speech-to-speech capabilities drawn as a
// voice table.

import { useState } from "react";
import { Check, Loader2, RefreshCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/app/DataTable";
import { PriceFacts } from "@/components/app/PriceFacts";
import { Note, Section } from "@/components/app/Section";
import { spokenText } from "@/lib/dialogue";
import { transcribe, wordMatch } from "@/lib/voice";
import { failureLine } from "@/lib/errors";
import { voiceModelChoices, type VoiceCatalogue } from "@/lib/choices";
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
      setState({ phase: "error", message: failureLine(error) });
    }
  };

  return (
    <Section
      title="Round trip"
      description="Send the clip to POST /v1/transcriptions and compare what comes back with what you sent."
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
  return <RoundTrip payload={payload} blob={blob} original={values.script ? spokenText(values.script) : String(values.text ?? "")} />;
}

interface Voice {
  voice_id: string;
  locale: string;
  gender?: string;
  polyglot?: boolean;
  other_locales?: string[];
}

/** The capability flags as badges, struck through where the model lacks one. */
function CapabilityBadges({ caps }: { caps: Record<string, unknown> }) {
  const flags = Object.entries(caps).filter(([, v]) => typeof v === "boolean") as [string, boolean][];
  if (!flags.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {flags.map(([k, v]) => (
        <Badge
          key={k}
          variant={v ? "secondary" : "outline"}
          className={v ? "" : "text-muted-foreground line-through decoration-muted-foreground/50"}
        >
          {k.replace(/^supports_/, "").replace(/_/g, " ")}
        </Badge>
      ))}
    </div>
  );
}

/** How many voices came, and how many entries there are: a voice counts once per language it speaks. */
function voicesLine(catalogue: VoiceCatalogue): string {
  const unique = new Set(catalogue.voices.map((v) => v.voice_id)).size;
  const total = catalogue.total_voices ?? catalogue.voices.length;
  const listed = `${unique} voice${unique === 1 ? "" : "s"}`;
  if (total <= catalogue.voices.length) return listed;
  return `${listed} on this page, of ${total.toLocaleString()} voice and language pairs${catalogue.next_offset ? ` (next page: offset ${catalogue.next_offset})` : ""}`;
}

/**
 * GET /v1/voices drawn for reading: what the described model supports, and
 * every model the engine offers with what sets each apart.
 */
export function voiceCatalogue(body: Body) {
  const catalogue = body as unknown as VoiceCatalogue;
  if (!Array.isArray(catalogue.voices)) return null;
  const caps = catalogue.capabilities ?? {};
  const rate =
    typeof caps.min_speaking_rate === "number" && typeof caps.max_speaking_rate === "number"
      ? ` · speaking rate ${caps.min_speaking_rate}×–${caps.max_speaking_rate}×`
      : "";
  const models = voiceModelChoices(catalogue);
  return (
    <>
      <Section
        title={[catalogue.engine, catalogue.model].filter(Boolean).join(" · ") || "Voices"}
        description={`${voicesLine(catalogue)} · default ${catalogue.default_voice_id ?? "none"}, ${catalogue.default_audio_format ?? "any format"}${rate}`}
      >
        <CapabilityBadges caps={caps} />
      </Section>
      {models.length > 0 && (
        <Section title="Models" description="Send one as model on POST /v1/speech. Each reports its own voices and capabilities.">
          <DataTable
            columns={[
              {
                label: "model",
                value: (m: (typeof models)[number]) => (
                  <span className="flex flex-col gap-1">
                    <span className="font-medium">{m.label}</span>
                    <code className="text-[11px] text-muted-foreground">{m.value}</code>
                    {(m.badges ?? []).length > 0 && (
                      <span className="flex flex-wrap gap-1">
                        {(m.badges ?? []).map((b) => (
                          <Badge key={b} variant="outline" className="text-[10px]">
                            {b}
                          </Badge>
                        ))}
                      </span>
                    )}
                  </span>
                ),
              },
              { label: "about", value: (m) => <span className="whitespace-normal text-muted-foreground">{m.description}</span> },
            ]}
            rows={models}
          />
        </Section>
      )}
      {catalogue.model_selectable === false && (
        <Note>{catalogue.engine} takes the model from the voice: each voice belongs to one model, and a model field is refused.</Note>
      )}
    </>
  );
}

export function speechCapabilities(body: Body) {
  const voices = body.voices as Voice[] | undefined;
  if (!voices) return null;
  return (
    <Section
      title={`${body.engine} · ${body.model}`}
      description={`${voices.length} voices · input ${(body.input_sample_rates as number[]).join("/")} Hz, output ${(body.output_sample_rates as number[]).join("/")} Hz · context ${Number(body.context_window_length).toLocaleString()} tokens`}
    >
      <CapabilityBadges caps={body} />
      <PriceFacts pricing={body.pricing} />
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
