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
import { FileAudio, Languages, Loader2, Mic, Square, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Note } from "@/components/app/Section";
import { LevelMeter } from "@/components/voice/LevelMeter";
import { TranscriptResult } from "@/components/voice/TranscriptResult";
import { useRecorder, type Clip } from "@/components/voice/useRecorder";
import { curlFor, redact, send } from "@/lib/http";
import { explain } from "@/lib/explain";
import { clock, kb, pretty } from "@/lib/format";
import { transcribe } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { useConnection } from "@/stores/connection";
import { pane, toneFor } from "@/stores/response";
import type { Body, ScreenProps } from "@/endpoints/types";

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
// picked means the gateway's own order.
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
    <div className="flex flex-wrap gap-2">
      {known.map((engine) => {
        const index = picked.indexOf(engine);
        const keyed = available.has(engine);
        const chip = (
          <button
            type="button"
            aria-pressed={index >= 0}
            onClick={() => onChange(index >= 0 ? picked.filter((e) => e !== engine) : [...picked, engine])}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-lg border px-3 font-mono text-[12.5px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              index >= 0 ? "border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted",
              !keyed && "border-dashed",
            )}
          >
            {index >= 0 && (
              <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                {index + 1}
              </span>
            )}
            {engine}
            {!keyed && <span className="text-[10px] text-amber-600 dark:text-amber-400">no key</span>}
          </button>
        );
        return keyed ? (
          <span key={engine}>{chip}</span>
        ) : (
          <Tooltip key={engine}>
            <TooltipTrigger asChild>{chip}</TooltipTrigger>
            <TooltipContent>No key for this engine under this caller: picking it shows the fallback</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

export function Transcription({ endpoint }: ScreenProps) {
  const form = useForm();
  const recorder = useRecorder();
  const [clip, setClip] = useState<(Clip & { url: string }) | null>(null);
  const [busy, setBusy] = useState(false);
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

      <div className="grid gap-4 @lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2">
            <Label htmlFor="tr-language" className="font-mono text-[12.5px]">
              language
            </Label>
            <span className="text-[10.5px] tracking-wide text-muted-foreground uppercase">optional</span>
          </div>
          <Input
            id="tr-language"
            value={form.language}
            onChange={(e) => form.update({ language: e.target.value })}
            placeholder="detect it"
            spellCheck={false}
            autoComplete="off"
            className="font-mono text-[13px]"
          />
          <p className="text-xs text-muted-foreground">e.g. en; omit to let the engine detect it</p>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[12.5px] font-medium">engines</span>
            <span className="text-[10.5px] tracking-wide text-muted-foreground uppercase">optional</span>
          </div>
          <EnginePicker known={known} available={available} picked={form.engines} onChange={(engines) => form.update({ engines })} />
          <p className="text-xs text-muted-foreground">
            {form.engines.length ? `tries ${form.engines.join(" → ")}` : `none picked: the gateway's order, ${known.join(" → ")}`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={go} disabled={!clip || busy || recorder.recording}>
          {busy ? <Loader2 className="animate-spin" /> : <Languages />}
          Transcribe
          <Kbd className="ml-1 bg-primary-foreground/15 text-primary-foreground">⌘↵</Kbd>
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
