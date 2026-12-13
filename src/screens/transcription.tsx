// POST /v1/transcriptions from the microphone or a file.
//
// The gateway tries openai, then google (or the order you give), and moves to
// the next engine when one rejects its key, is rate limited, out of quota, or
// down; `attempts` lists the ones that failed first. A recording goes as the
// browser made it. The body is JSON with the audio in base64, so it counts
// against the gateway's general request limit (1 MiB by default): a minute
// of speech from the microphone fits easily.

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { Check, FileAudio, Languages, Loader2, Mic, Quote, Square, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Note } from "@/components/app/Section";
import { Combobox } from "@/components/pickers/Combobox";
import { QuickValues } from "@/components/pickers/ValueHelpers";
import { LabeledField } from "@/components/request/LabeledField";
import { LevelMeter } from "@/components/voice/LevelMeter";
import { TranscriptResult } from "@/components/voice/TranscriptResult";
import { useRecorder, type Clip } from "@/components/voice/useRecorder";
import { curlFor, redact, send } from "@/lib/http";
import { explain } from "@/lib/explain";
import { clock, kb, pretty } from "@/lib/format";
import { transcribe } from "@/lib/voice";
import { localeName } from "@/lib/choices";
import { cn } from "@/lib/utils";
import { useConnection } from "@/stores/connection";
import { pane, toneFor } from "@/stores/response";
import type { Body, Choice, ScreenProps } from "@/endpoints/types";

const PATH = "/v1/transcriptions";

// What the form holds, kept while the page is open.
const useForm = create<{ language: string; engines: string[]; update: (patch: { language?: string; engines?: string[] }) => void }>(
  (set) => ({
    language: "",
    engines: [],
    update: (patch) => set(patch),
  }),
);

interface EnginesBody {
  engines: string[];
  available: string[];
}

// Both engines take a bare language (en) or a locale (en-US); a locale also
// tells them the accent to expect.
const LANGUAGES: Choice[] = [
  "en-US",
  "en-GB",
  "en-AU",
  "en-IN",
  "es-ES",
  "es-MX",
  "fr-FR",
  "fr-CA",
  "de-DE",
  "it-IT",
  "pt-BR",
  "pt-PT",
  "nl-NL",
  "sv-SE",
  "pl-PL",
  "tr-TR",
  "ru-RU",
  "uk-UA",
  "ar-SA",
  "hi-IN",
  "ja-JP",
  "ko-KR",
  "zh-CN",
  "zh-TW",
  "vi-VN",
  "id-ID",
].map((value) => ({ value, label: localeName(value), description: value }));

const ENGINE_ABOUT: Record<string, { name: string; about: string }> = {
  openai: { name: "OpenAI", about: "gpt-transcribe on the OpenAI API" },
  google: { name: "Google", about: "Google Cloud Speech-to-Text" },
};

// Something to say, for a first recording: each one tests something an
// engine can get wrong.
const PHRASES: [string, string][] = [
  ["Tongue twister", "She sells seashells by the seashore, and the shells she sells are surely seashells."],
  ["Numbers & dates", "Order 4471 ships on March 3rd, 2027, for $129.99, to 221B Baker Street."],
  ["Names", "Siobhan, Joaquin, and Xiaoming met Nguyen at the Reykjavik office on Tuesday."],
  ["Jargon", "Kubernetes restarted the pod after the liveness probe timed out on the gRPC endpoint."],
  ["Spanish", "Buenos días. ¿Podría decirme dónde está la estación de tren más cercana?"],
];

function RecordButton({ recording, onClick }: { recording: boolean; onClick: () => void }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <span className="relative flex size-16">
        {recording && <span className="absolute inset-0 animate-ping rounded-full bg-rose-500 opacity-25" />}
        <button
          type="button"
          onClick={onClick}
          aria-label={recording ? "Stop recording" : "Record from the microphone"}
          className={cn(
            "relative flex size-16 items-center justify-center rounded-full shadow-lg transition-all outline-none focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-95",
            recording
              ? "bg-rose-500 text-white shadow-rose-500/30 hover:bg-rose-600"
              : "bg-primary text-primary-foreground shadow-primary/30 hover:bg-primary/90",
          )}
        >
          {recording ? <Square className="size-5 fill-current" /> : <Mic className="size-6" />}
        </button>
      </span>
      <span className="text-xs font-medium text-muted-foreground">{recording ? "Stop" : "Record"}</span>
    </div>
  );
}

// Engines in the order to try: click to add, click again to drop. None
// picked means the gateway's own order. Each card says what the engine is
// and whether this caller holds a key for it.
function EnginePicker({
  known,
  available,
  picked,
  onChange,
}: {
  known: string[];
  available: Set<string>;
  picked: string[];
  onChange: (engines: string[]) => void;
}) {
  return (
    <div className="grid gap-2 @md:grid-cols-2">
      {known.map((engine) => {
        const index = picked.indexOf(engine);
        const keyed = available.has(engine);
        const about = ENGINE_ABOUT[engine];
        const card = (
          <button
            type="button"
            aria-pressed={index >= 0}
            onClick={() => onChange(index >= 0 ? picked.filter((e) => e !== engine) : [...picked, engine])}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg border border-input bg-card/40 p-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              index >= 0 ? "border-primary bg-primary/5 ring-1 ring-primary/40" : "hover:border-primary/40 hover:bg-accent/40",
              !keyed && "border-dashed",
            )}
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                index >= 0 ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {index >= 0 ? index + 1 : <Check className="size-3.5 opacity-30" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="text-sm font-medium">{about?.name ?? engine}</span>
                <code className="text-[11px] text-muted-foreground">{engine}</code>
                {!keyed && (
                  <Badge variant="outline" className="h-4.5 px-1.5 text-[10px] font-normal text-amber-600 dark:text-amber-400">
                    no key
                  </Badge>
                )}
              </span>
              {about && <span className="block text-xs text-muted-foreground">{about.about}</span>}
            </span>
          </button>
        );
        return keyed ? (
          <span key={engine}>{card}</span>
        ) : (
          <Tooltip key={engine}>
            <TooltipTrigger asChild>{card}</TooltipTrigger>
            <TooltipContent>No key for this engine under this caller: picking it shows the fallback</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

/** The engines this console knows how to describe, for the provider switch. */
export const TRANSCRIPTION_ENGINES: readonly string[] = Object.keys(ENGINE_ABOUT);

/**
 * The provider switch narrows transcription to its engine, or back to the
 * gateway's own order with none.
 */
export function followProvider(engine: string | undefined) {
  useForm.getState().update({ engines: engine ? [engine] : [] });
}

export function Transcription({ endpoint }: ScreenProps) {
  const form = useForm();
  const recorder = useRecorder();
  const [clip, setClip] = useState<(Clip & { url: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [phrase, setPhrase] = useState("");
  const clipUrl = useRef<string | null>(null);

  const base = useConnection((s) => s.baseUrl);
  const enginesQuery = useQuery({
    queryKey: ["transcription-engines", base],
    queryFn: async () => {
      const response = await send({ method: "GET", profile: true }, { path: "/v1/transcriptions/engines" });
      return response.ok ? ((await response.json()) as EnginesBody) : null;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
  const known = enginesQuery.data?.engines ?? ["openai", "google"];
  const available = new Set(enginesQuery.data?.available ?? known);

  const keep = (next: Clip | null) => {
    if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    clipUrl.current = next ? URL.createObjectURL(next.blob) : null;
    setClip(next && clipUrl.current ? { ...next, url: clipUrl.current } : null);
  };
  useEffect(
    () => () => {
      if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    },
    [],
  );

  const toggleRecording = async () => {
    if (recorder.recording) {
      keep(await recorder.stop());
      return;
    }
    try {
      await recorder.start();
    } catch (error) {
      pane.reset();
      pane.write("err", "The microphone is not available", `${error}\n\nAllow microphone access for this page, then try again.`);
    }
  };

  const go = async () => {
    if (!clip || busy || recorder.recording) return;
    setBusy(true);
    pane.reset();
    pane.write("pending", `POST ${PATH} … ${kb(clip.blob.size)} of ${clip.mime}`, "");
    try {
      const result = await transcribe(clip.blob, { mime: clip.mime, language: form.language.trim() || undefined, engines: form.engines });
      pane.request({ method: "POST", path: PATH, body: redact(result.sent), curl: curlFor(endpoint, PATH, result.sent, "POST") });
      pane.result(result.status, result.ms);
      pane.write(toneFor(result.status), `POST ${PATH} → HTTP ${result.status} (${result.ms} ms)`, pretty(result.body));
      pane.hint(explain(result.status, typeof result.body === "string" ? result.body : JSON.stringify(result.body)));
      if (result.ok && result.body && typeof result.body === "object") {
        const body = result.body as Body;
        pane.chips(body);
        pane.extra(<TranscriptResult body={body} />);
      }
    } catch (error) {
      pane.write("err", "transcription failed", String(error));
    } finally {
      setBusy(false);
    }
  };

  // ⌘↵ transcribes, as it sends on every other screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void go();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="@container space-y-5">
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-5 bg-gradient-to-br from-primary/10 via-transparent to-transparent p-5 @md:flex-row @md:items-center">
          <RecordButton recording={recorder.recording} onClick={toggleRecording} />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[15px] font-semibold tracking-tight">
              {recorder.recording ? (
                <span className="flex items-center gap-2">
                  <span className="size-2 animate-pulse rounded-full bg-rose-500" />
                  Recording <span className="font-mono tabular">{clock(recorder.elapsed)}</span>
                </span>
              ) : clip ? (
                "Clip ready"
              ) : (
                "Record or choose audio"
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {recorder.recording
                ? "Speak now, then press stop."
                : "A minute of speech from the microphone fits easily under the gateway's 1 MiB body limit."}
            </p>
            <LevelMeter analyser={recorder.analyser} tone="rose" bars={28} />
            {phrase && (
              <p className="flex gap-2 rounded-md border-l-2 border-primary/60 bg-background/60 px-3 py-2 text-[13px] leading-snug">
                <Quote className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                {phrase}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-muted-foreground">or</span>
            <Button variant="outline" size="sm" asChild>
              <label className="cursor-pointer">
                <Upload /> Choose a file
                <input
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) keep({ blob: file, mime: file.type || "audio/mpeg", seconds: null, name: file.name });
                  }}
                />
              </label>
            </Button>
          </div>
        </div>
        {clip && (
          <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3">
            <FileAudio className="size-4 shrink-0 text-muted-foreground" />
            <audio controls src={clip.url} className="h-9 min-w-48 flex-1" />
            <Badge variant="secondary" className="font-mono text-[11px]">
              {clip.mime}
            </Badge>
            <span className="font-mono text-xs text-muted-foreground tabular">
              {clip.name ? `${clip.name} · ` : ""}
              {kb(clip.blob.size)}
              {clip.seconds ? ` · ${clip.seconds.toFixed(1)} s` : ""}
            </span>
            <Button variant="ghost" size="icon-xs" aria-label="Discard the clip" onClick={() => keep(null)}>
              <X />
            </Button>
          </div>
        )}
      </Card>

      <div className="space-y-1.5">
        <p className="text-[13px] font-medium">Something to read aloud</p>
        <QuickValues
          options={PHRASES.map(([label, text]) => [text, label] as const)}
          value={phrase}
          onPick={(v) => setPhrase(v === phrase ? "" : v)}
        />
        <p className="text-xs text-muted-foreground">Pick one, then record yourself reading it and compare what comes back.</p>
      </div>

      <div className="grid gap-4 @lg:grid-cols-2">
        <LabeledField
          id="tr-language"
          label="Language"
          apiName="language"
          optional
          hint={
            form.language
              ? "A hint, not a filter: speech in another language still comes back, often worse."
              : "Left out: the engine works out the language itself."
          }
        >
          <Combobox
            id="tr-language"
            value={form.language}
            onChange={(language) => form.update({ language })}
            choices={LANGUAGES}
            placeholder="Detect automatically"
            clearable
          />
        </LabeledField>
        <div className="@lg:col-span-2">
          <LabeledField
            id="tr-engines"
            label="Engines, in the order to try"
            apiName="engines"
            optional
            hint={
              form.engines.length
                ? `Tries ${form.engines.map((e) => ENGINE_ABOUT[e]?.name ?? e).join(", then ")}.`
                : `None picked: the gateway's order, ${known.map((e) => ENGINE_ABOUT[e]?.name ?? e).join(", then ")}.`
            }
          >
            <EnginePicker known={known} available={available} picked={form.engines} onChange={(engines) => form.update({ engines })} />
          </LabeledField>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={go} disabled={!clip || busy || recorder.recording}>
          {busy ? <Loader2 className="animate-spin" /> : <Languages />}
          Transcribe
          <Kbd className="ml-1 bg-primary-foreground/15 text-primary-foreground max-md:hidden pointer-coarse:hidden">⌘↵</Kbd>
        </Button>
        {!clip && !recorder.recording && <span className="text-xs text-muted-foreground">Record or choose a clip first.</span>}
      </div>

      <Note>
        The gateway falls back across engines on a rejected key, a rate limit, exhausted quota, or an outage, and lists the attempts that
        failed first. A user token needs the speech capability.
      </Note>
    </div>
  );
}
