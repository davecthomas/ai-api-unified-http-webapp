// WS /v1/speech-to-speech: a live spoken conversation through the gateway.
//
// The socket and the audio live in lib/realtime; this screen collects what
// session.start carries, draws the open Session (its state, the levels both
// ways, the transcript, the running usage), and writes the start frame and
// the closing summary to the response pane. Settings are read from the
// model's capabilities, so a control the model cannot honor is disabled and
// says why.

import { useEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { AlertTriangle, ChevronRight, Hand, ImagePlus, Loader2, Mic, MicOff, Send, Settings2, Square, Upload } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Note } from "@/components/app/Section";
import { SuggestInput } from "@/components/request/SuggestInput";
import { LevelMeter } from "@/components/voice/LevelMeter";
import { Transcript } from "@/components/voice/Transcript";
import { UsageTable } from "@/components/voice/UsageTable";
import { Why } from "@/components/app/Why";
import { useDebounced } from "@/hooks/use-debounced";
import {
  DEFAULT_SYSTEM,
  END_REASONS,
  Session,
  fetchCapabilities,
  prepareImage,
  previousExchanges,
  totalTokens,
  type Capabilities,
  type Phase,
} from "@/lib/realtime";
import { TOOLS, run } from "@/lib/tools";
import { blobToBase64 } from "@/lib/voice";
import { clock, pretty } from "@/lib/format";
import { cn } from "@/lib/utils";
import { connection, useConnection } from "@/stores/connection";
import { actingAs } from "@/stores/context";
import { pane } from "@/stores/response";
import type { ScreenProps } from "@/endpoints/types";

const ASSETS = `${import.meta.env.BASE_URL}assets/`;
const DEFAULT = "__default__"; // Radix Select refuses an empty value

const ENGINES: [string, string][] = [
  ["", "The deployment's (nova-sonic)"],
  ["nova-sonic", "nova-sonic · Amazon Nova Sonic on Bedrock"],
  ["openai-realtime", "openai-realtime · OpenAI Realtime"],
];

const MODELS = [
  { value: "amazon.nova-2-5-sonic", label: "nova-sonic", engine: "nova-sonic" },
  { value: "amazon.nova-2-sonic-v1:0", label: "nova-sonic", engine: "nova-sonic" },
  { value: "gpt-realtime-2.1", label: "openai-realtime", engine: "openai-realtime" },
];

const TURN_LABELS: Record<string, string> = {
  server: "server · voice activity",
  semantic: "semantic · the model judges when you are done",
  manual: "manual · push to talk",
};

const OVERFLOW_LABELS: Record<string, string> = {
  truncate: "truncate · drop the oldest turns",
  error: "error · end the session",
};

// Pictures from the classification cases, so a session can be shown one
// without a file to hand.
const SAMPLE_PICTURES: [string, string][] = [
  ["sunset_mountains.png", "a sunset over mountains"],
  ["red_circle_blue_square.png", "a red circle and a blue square"],
  ["classify/light_red.png", "a red traffic light"],
  ["classify/gauge_half.png", "a gauge at half"],
  ["classify/chart_volatile.png", "a volatile chart"],
];

const PHASE_LABELS: Record<Phase, string> = {
  connecting: "Connecting…",
  listening: "Listening",
  "hearing you": "Hearing you",
  thinking: "Thinking",
  speaking: "Model speaking",
  muted: "Muted",
  closing: "Ending the session…",
  ended: "Ended",
};

const PHASE_DOTS: Record<Phase | "idle", string> = {
  idle: "bg-muted-foreground/50",
  connecting: "bg-amber-500 animate-pulse",
  listening: "bg-emerald-500",
  "hearing you": "bg-rose-500 animate-pulse",
  thinking: "bg-amber-500 animate-pulse",
  speaking: "bg-violet-500 animate-pulse",
  muted: "bg-muted-foreground",
  closing: "bg-amber-500 animate-pulse",
  ended: "bg-muted-foreground/50",
};

// --- Settings, kept while the page is open ----------------------------------

interface Settings {
  engine: string;
  model: string;
  voice_id: string;
  turn_detection: string;
  sensitivity: string;
  context_overflow: string;
  max_output_tokens: string;
  temperature: string;
  top_p: string;
  system_prompt: string;
  tools: string[];
  tool_choice: string;
  carry: boolean;
  muted: boolean;
  echoGuard: boolean;
}

const useSettings = create<Settings & { update: (patch: Partial<Settings>) => void }>((set) => ({
  engine: "",
  model: "",
  voice_id: "",
  turn_detection: "",
  sensitivity: "",
  context_overflow: "",
  max_output_tokens: "",
  temperature: "",
  top_p: "",
  system_prompt: DEFAULT_SYSTEM,
  tools: ["get_current_time"],
  tool_choice: "",
  carry: false,
  muted: false,
  echoGuard: true,
  update: (patch) => set(patch),
}));

const toNumber = (text: string) => (text.trim() === "" ? null : Number(text));

/** Re-renders on an interval while active: the clock and the speaking state move on their own. */
function useTicker(active: boolean, ms: number) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(tick, ms);
    return () => clearInterval(t);
  }, [active, ms]);
}

const NO_SUBSCRIBE = () => () => {};
const NO_VERSION = () => 0;

// --- Pane writes ---------------------------------------------------------------

// A WebSocket has no curl; websocat speaks one from a shell. A server client
// sends the key as a header, so its session.start carries none.
function websocatFor(frame: Record<string, unknown>): string {
  const url = `${connection.base().replace(/^http/, "ws")}/v1/speech-to-speech`;
  return [
    "# A WebSocket has no curl: websocat speaks one from a shell. The key goes",
    "# in the header, so session.start must not carry it too (4400).",
    `websocat -H 'Authorization: Bearer $KEY' '${url}'`,
    "# then send this as the first text frame:",
    JSON.stringify(frame),
  ].join("\n");
}

function onStarted(s: Session) {
  pane.write("ok", `WS /v1/speech-to-speech → session ${s.info?.session_id ?? "?"} open`, pretty(s.info));
  pane.chips({ engine: s.info?.engine, model: s.info?.model });
}

function onClosed(s: Session) {
  const ok = s.closeCode === 1000;
  const reason = s.ended ? (END_REASONS[s.ended.reason] ?? s.ended.reason) : `Closed ${s.closeCode}`;
  pane.write(
    ok ? "ok" : "err",
    `WS /v1/speech-to-speech → ${reason.toLowerCase()}${s.startedAt ? ` after ${clock(s.elapsed)}` : ""}`,
    pretty({ session_started: s.info, usage: s.usage, ended: s.ended && { reason: s.ended.reason }, close_code: s.closeCode }),
  );
  pane.chips({
    engine: s.info?.engine,
    model: s.info?.model,
    ...(s.usage ? { usd_cost: s.usage.usd_cost ?? null, usage: { total_tokens: totalTokens(s.usage) } } : {}),
  });
}

// --- Pieces --------------------------------------------------------------------

function Choice({
  id,
  label,
  value,
  options,
  onChange,
  reason,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
  reason?: string | null;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Why reason={reason} className="block">
        <Select value={value || DEFAULT} onValueChange={(v) => onChange(v === DEFAULT ? "" : v)} disabled={Boolean(reason)}>
          <SelectTrigger id={id} className="w-full text-[13px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map(([v, l]) => (
              <SelectItem key={v || DEFAULT} value={v || DEFAULT} className="text-[13px]">
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Why>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
  reason,
  hint,
  min,
  max,
  step,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  reason?: string | null;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Why reason={reason} className="block">
        <Input
          id={id}
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          placeholder="the model's"
          disabled={Boolean(reason)}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono text-[13px]"
        />
      </Why>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onChange,
  reason,
}: {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (on: boolean) => void;
  reason?: string | null;
}) {
  return (
    <Why reason={reason} className="block">
      <div className={cn("flex items-start gap-3 rounded-lg border bg-card/40 px-3 py-2.5", reason && "opacity-60")}>
        <Switch id={id} checked={checked && !reason} onCheckedChange={onChange} disabled={Boolean(reason)} className="mt-0.5" />
        <div className="space-y-0.5">
          <Label htmlFor={id} className="text-[13px]">
            {label}
          </Label>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
      </div>
    </Why>
  );
}

function TalkButton({ phase, onStart, onStop }: { phase: Phase | "idle"; onStart: () => void; onStop: () => void }) {
  const busy = phase === "connecting" || phase === "closing";
  const live = phase !== "idle" && phase !== "ended" && !busy;
  const active = phase === "hearing you" || phase === "speaking";
  const caption = busy
    ? phase === "connecting"
      ? "Connecting"
      : "Ending"
    : live
      ? "Stop"
      : phase === "ended"
        ? "Start again"
        : "Start talking";
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <span className="relative flex size-16">
        {active && (
          <span
            className={cn("absolute inset-0 animate-ping rounded-full opacity-25", phase === "speaking" ? "bg-violet-500" : "bg-rose-500")}
          />
        )}
        <button
          type="button"
          onClick={live ? onStop : onStart}
          disabled={busy}
          aria-label={live ? "Stop the session" : "Start talking"}
          className={cn(
            "relative flex size-16 items-center justify-center rounded-full shadow-lg transition-all outline-none focus-visible:ring-4 focus-visible:ring-ring/50 active:scale-95 disabled:opacity-70",
            live || busy
              ? "bg-rose-500 text-white shadow-rose-500/30 hover:bg-rose-600"
              : "bg-primary text-primary-foreground shadow-primary/30 hover:bg-primary/90",
          )}
        >
          {busy ? (
            <Loader2 className="size-6 animate-spin" />
          ) : live ? (
            <Square className="size-5 fill-current" />
          ) : (
            <Mic className="size-6" />
          )}
        </button>
      </span>
      <span className="text-xs font-medium text-muted-foreground">{caption}</span>
    </div>
  );
}

function PicturePicker({ reason, onPick }: { reason: string | null; onPick: (blob: Blob, label: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <DropdownMenu>
        <Why reason={reason}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon-sm" disabled={Boolean(reason)} aria-label="Show the model a picture">
              <ImagePlus />
            </Button>
          </DropdownMenuTrigger>
        </Why>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Show the model a picture</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => file.current?.click()}>
            <Upload /> From this computer…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {SAMPLE_PICTURES.map(([path, label]) => (
            <DropdownMenuItem
              key={path}
              onSelect={async () => {
                const response = await fetch(`${ASSETS}${path}`);
                if (response.ok) onPick(await response.blob(), label);
              }}
            >
              <img src={`${ASSETS}${path}`} alt="" className="h-6 w-9 rounded border object-cover" />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked) onPick(picked, picked.name);
        }}
      />
    </>
  );
}

// The top of the screen: the big control, what the session is doing, and
// the levels both ways. It re-renders on its own ticker, so the clock and the
// speaking state move without redrawing the transcript.
function SessionHero({ session, onStart, onStop }: { session: Session | null; onStart: () => void; onStop: () => void }) {
  const live = Boolean(session?.live);
  useTicker(live, 250);
  const muted = useSettings((s) => s.muted);
  const echoGuard = useSettings((s) => s.echoGuard);
  const update = useSettings((s) => s.update);
  const held = useConnection((s) => s.held);

  const phase: Phase | "idle" = session ? session.phase : "idle";
  const info = session?.info;
  const label =
    phase === "idle"
      ? "Ready"
      : phase === "ended"
        ? `${session?.ended ? (END_REASONS[session.ended.reason] ?? session.ended.reason) : "Ended"}${session?.startedAt ? ` after ${clock(session.elapsed)}` : ""}`
        : `${PHASE_LABELS[phase]}${phase === "speaking" && session?.echoGuard ? " · mic off" : ""}`;
  const manual = live && (info?.turn_detection ?? session?.options.turn_detection) === "manual";
  const idle = session?.idleRemaining ?? null;

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col gap-5 bg-gradient-to-br from-primary/10 via-transparent to-violet-500/5 p-5 @md:flex-row @md:items-center">
        <TalkButton phase={phase} onStart={onStart} onStop={onStop} />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="flex items-center gap-2">
              <span className={cn("size-2 rounded-full", PHASE_DOTS[phase])} />
              <span className="text-[15px] font-semibold tracking-tight">{label}</span>
            </span>
            {session?.startedAt && live && (
              <span className="font-mono text-xs text-muted-foreground tabular">
                {clock(session.elapsed)}
                {info ? ` / ${clock(info.max_session_seconds)}` : ""}
              </span>
            )}
          </div>
          {info ? (
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary" className="font-mono text-[11px]">
                {info.engine} · {info.model}
              </Badge>
              <Badge variant="outline" className="text-[11px]">
                voice {info.voice_id}
              </Badge>
              {info.turn_detection && (
                <Badge variant="outline" className="text-[11px]">
                  turns {info.turn_detection}
                </Badge>
              )}
              {info.context_overflow && (
                <Badge variant="outline" className="text-[11px]">
                  on overflow {info.context_overflow}
                </Badge>
              )}
              <Badge variant="outline" className="font-mono text-[11px]" title={info.session_id}>
                session {info.session_id.slice(0, 8)}
              </Badge>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {phase === "idle"
                ? "Press Start, allow the microphone, then speak."
                : phase === "connecting"
                  ? session?.awaitingMic
                    ? "Waiting for the microphone: allow it in the browser's prompt by the address bar."
                    : "Opening the socket and sending session.start…"
                  : "The session is closed."}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-2">
              <span className="w-10 text-[11px] text-muted-foreground">You</span>
              <LevelMeter analyser={live ? (session?.inputAnalyser ?? null) : null} dimmed={session?.micOff} />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-10 text-[11px] text-muted-foreground">Model</span>
              <LevelMeter analyser={live ? (session?.outputAnalyser ?? null) : null} tone="violet" />
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-row flex-wrap items-center gap-3 @md:flex-col @md:items-stretch">
          <Toggle
            variant="outline"
            size="sm"
            pressed={muted}
            onPressedChange={(on) => {
              update({ muted: on });
              session?.setMuted(on);
            }}
            aria-label="Mute the microphone"
            className="data-[state=on]:border-rose-500/50 data-[state=on]:bg-rose-500/10 data-[state=on]:text-rose-600 dark:data-[state=on]:text-rose-300"
          >
            {muted ? <MicOff /> : <Mic />}
            {muted ? "Muted" : "Mute"}
          </Toggle>
          <Tooltip>
            <TooltipTrigger asChild>
              <label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={echoGuard}
                  onCheckedChange={(on) => {
                    update({ echoGuard: on });
                    session?.setEchoGuard(on);
                  }}
                />
                Echo guard
              </label>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              Sends silence while the model talks, so through speakers it does not hear itself. Turn it off with headphones to talk over it.
            </TooltipContent>
          </Tooltip>
          {manual && (
            <Button size="sm" variant="secondary" onClick={() => session?.endTurn()}>
              <Hand /> I'm done speaking
            </Button>
          )}
        </div>
      </div>
      {idle !== null && (
        <div className="flex items-center gap-2 border-t bg-amber-500/10 px-5 py-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="size-3.5" /> The provider ends this session in {idle} s unless you speak or type.
        </div>
      )}
      {held?.kind === "run grant" && (
        <Alert className="rounded-none border-x-0 border-b-0">
          <AlertTriangle />
          <AlertTitle>A run grant opens no socket</AlertTitle>
          <AlertDescription>Speech to speech takes the API key or a user token with the speech_to_speech capability.</AlertDescription>
        </Alert>
      )}
    </Card>
  );
}

// --- The screen ----------------------------------------------------------------

export function SpeechToSpeech(_props: ScreenProps) {
  const settings = useSettings();
  const update = settings.update;
  const [session, setSession] = useState<Session | null>(null);
  const [capsAtStart, setCapsAtStart] = useState<Capabilities | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [typed, setTyped] = useState("");
  const sessionRef = useRef<Session | null>(null);

  // Every frame that changes what is drawn bumps the session's version.
  useSyncExternalStore(session ? session.subscribe : NO_SUBSCRIBE, session ? session.getVersion : NO_VERSION);

  // Leaving the screen ends the session and lets go of the microphone.
  useEffect(() => () => sessionRef.current?.dispose(), []);

  const base = useConnection((s) => s.baseUrl);
  const model = useDebounced(settings.model.trim(), 500);
  const capsQuery = useQuery({
    queryKey: ["s2s-capabilities", base, settings.engine, model],
    queryFn: () => fetchCapabilities(settings.engine, model),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const caps = capsQuery.data ?? null;

  // A choice the model does not offer falls back to its default rather than
  // being sent and refused.
  const voice = caps?.voices.some((v) => v.voice_id === settings.voice_id) ? settings.voice_id : "";
  const turn = caps?.turn_detection_modes?.includes(settings.turn_detection) ? settings.turn_detection : "";
  const overflowModes = caps?.context_overflow_modes ?? [];
  const overflow = overflowModes.includes(settings.context_overflow) ? settings.context_overflow : "";
  const toolsOff = caps?.supports_tool_use === false;
  const samplingReason = caps?.supports_sampling_parameters === false ? "This model takes no sampling parameters" : null;
  const sensitivityReason = caps?.supports_turn_detection_sensitivity === false ? "This model has one sensitivity" : null;
  const overflowReason = caps && !overflowModes.length ? "This model offers no choice" : null;
  const previous = previousExchanges();
  const carryReason = !previous.length
    ? "No earlier session yet"
    : caps?.supports_history === false
      ? "This model does not take history"
      : null;

  const live = Boolean(session?.live);
  const open = live && session?.status !== "connecting" && session?.status !== "closing";
  const pictureReason = !open ? "Start a session first" : capsAtStart?.supports_image_input ? null : "This model takes no pictures";
  const typeReason = !open ? "Start a session first" : capsAtStart?.supports_text_input === false ? "This model takes no typed text" : null;
  const enabledTools = toolsOff ? [] : TOOLS.filter((t) => settings.tools.includes(t.name));

  const start = async () => {
    if (connection.held()?.kind === "run grant") {
      pane.reset();
      pane.write(
        "warn",
        "A run grant opens no socket",
        "Speech to speech takes the API key or a user token with the speech_to_speech capability. Use the API key again, or mint a user token.",
      );
      return;
    }
    const st = useSettings.getState();
    const s = new Session({
      engine: st.engine,
      model: st.model.trim(),
      voice_id: voice,
      turn_detection: turn,
      sensitivity: sensitivityReason ? "" : st.sensitivity,
      context_overflow: overflow,
      max_output_tokens: toNumber(st.max_output_tokens),
      temperature: samplingReason ? null : toNumber(st.temperature),
      top_p: samplingReason ? null : toNumber(st.top_p),
      system_prompt: st.system_prompt.trim(),
      history: st.carry && !carryReason ? previous : [],
      tools: enabledTools,
      tool_choice: st.tool_choice,
      tags: actingAs.tags(),
      runTool: run,
    });
    s.muted = st.muted;
    s.echoGuard = st.echoGuard;
    s.idleLimit = caps?.idle_timeout_seconds ?? null;
    s.hooks = { started: onStarted, closed: onClosed };
    sessionRef.current?.dispose();
    sessionRef.current = s;
    setSession(s);
    setCapsAtStart(caps);
    setSettingsOpen(false);

    pane.reset();
    pane.request({
      method: "WS",
      path: "/v1/speech-to-speech",
      body: { ...s.startFrame, authorization: "Bearer $KEY" },
      curl: websocatFor(s.startFrame),
    });
    pane.write("pending", "WS /v1/speech-to-speech — connecting…", "");
    try {
      await s.open();
    } catch (error) {
      s.fail(error);
      pane.write("err", "WS /v1/speech-to-speech → could not start", String(error));
    }
  };

  const sendPicture = async (blob: Blob, label: string) => {
    const s = sessionRef.current;
    if (!s?.live) return;
    try {
      const { blob: ready, mime } = await prepareImage(blob);
      s.showImage(await blobToBase64(ready), mime, label, URL.createObjectURL(ready));
    } catch (error) {
      s.report(`could not send the picture: ${error}`);
    }
  };

  const say = () => {
    const text = typed.trim();
    if (!text || !session) return;
    session.say(text);
    setTyped("");
  };

  const voiceOptions: [string, string][] = [
    ["", `The model's default${caps?.default_voice_id ? `: ${caps.default_voice_id}` : ""}`],
    ...(caps?.voices ?? []).map((v): [string, string] => [
      v.voice_id,
      `${v.voice_id} · ${v.locale}${v.gender ? ` · ${v.gender}` : ""}${v.polyglot ? " · every language" : ""}`,
    ]),
  ];
  const turnOptions: [string, string][] = [
    ["", "The model's default"],
    ...(caps?.turn_detection_modes ?? []).map((m): [string, string] => [m, TURN_LABELS[m] ?? m]),
  ];
  const overflowOptions: [string, string][] = [
    ["", overflowModes.length ? "The model's default" : "Not offered"],
    ...overflowModes.map((m): [string, string] => [m, OVERFLOW_LABELS[m] ?? m]),
  ];
  const summary = [
    settings.engine || "deployment's engine",
    settings.model.trim() || "default model",
    `voice ${voice || "default"}`,
    turn && `turns ${turn}`,
    enabledTools.length ? `${enabledTools.length} tool${enabledTools.length > 1 ? "s" : ""}` : "no tools",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="@container space-y-4">
      <SessionHero session={session} onStart={start} onStop={() => session?.stop()} />

      <Collapsible open={settingsOpen} onOpenChange={setSettingsOpen} className="group/settings rounded-xl border">
        <CollapsibleTrigger className="flex w-full items-center gap-2.5 px-4 py-3 text-left">
          <Settings2 className="size-4 text-muted-foreground" />
          <span className="text-sm font-semibold whitespace-nowrap">Session settings</span>
          <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">{summary}</span>
          <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/settings:rotate-90" />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-5 border-t p-4">
          {live && <Note tone="warn">Locked while a session is live: session.start goes once, so changes apply to the next session.</Note>}
          <fieldset disabled={live} className="min-w-0 space-y-5">
            <div className="grid gap-4 @lg:grid-cols-2">
              <Choice
                id="ss-engine"
                label="Engine"
                value={settings.engine}
                options={ENGINES}
                onChange={(engine) => {
                  // A model from the other engine would be refused; the
                  // engine's own default needs no name (gateway 1.45.3).
                  const m = settings.model;
                  const clash =
                    (engine === "nova-sonic" && m.startsWith("gpt-")) || (engine === "openai-realtime" && m.startsWith("amazon."));
                  update({ engine, ...(clash ? { model: "" } : {}) });
                }}
              />
              <div className="space-y-1.5">
                <Label htmlFor="ss-model" className="text-xs">
                  Model
                </Label>
                <SuggestInput
                  id="ss-model"
                  value={settings.model}
                  onChange={(m) => update({ model: m })}
                  suggestions={MODELS.filter((m) => !settings.engine || m.engine === settings.engine)}
                  placeholder="the engine's default"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {capsQuery.isFetching && !caps ? (
                <Skeleton className="h-5 w-72" />
              ) : caps ? (
                <>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {caps.engine} · {caps.model}
                  </Badge>
                  <Badge variant="outline" className="text-[11px]">
                    {caps.voices.length} voices
                  </Badge>
                  <Badge variant="outline" className="text-[11px]">
                    up to {clock(caps.max_session_seconds || 0)}
                  </Badge>
                  {caps.idle_timeout_seconds ? (
                    <Badge variant="outline" className="text-[11px]">
                      ends after {caps.idle_timeout_seconds} s quiet
                    </Badge>
                  ) : null}
                  {caps.supports_image_input && (
                    <Badge variant="outline" className="text-[11px]">
                      takes pictures
                    </Badge>
                  )}
                  {caps.supports_text_input && (
                    <Badge variant="outline" className="text-[11px]">
                      takes typed text
                    </Badge>
                  )}
                  <Badge variant="outline" className="text-[11px]">
                    {toolsOff ? "no tools" : "tools"}
                  </Badge>
                  {samplingReason && (
                    <Badge variant="outline" className="text-[11px]">
                      no temperature or top p
                    </Badge>
                  )}
                </>
              ) : (
                <Note tone="warn">Could not read the capabilities for this engine and model.</Note>
              )}
            </div>

            <div className="grid gap-4 @lg:grid-cols-3">
              <Choice id="ss-voice" label="Voice" value={voice} options={voiceOptions} onChange={(voice_id) => update({ voice_id })} />
              <Choice
                id="ss-turn"
                label="Turn detection"
                value={turn}
                options={turnOptions}
                onChange={(turn_detection) => update({ turn_detection })}
              />
              <Choice
                id="ss-sensitivity"
                label="Sensitivity"
                value={sensitivityReason ? "" : settings.sensitivity}
                options={[
                  ["", "The model's default"],
                  ["high", "high"],
                  ["medium", "medium"],
                  ["low", "low"],
                ]}
                onChange={(sensitivity) => update({ sensitivity })}
                reason={sensitivityReason}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ss-system" className="text-xs">
                System prompt
              </Label>
              <Textarea
                id="ss-system"
                rows={2}
                value={settings.system_prompt}
                onChange={(e) => update({ system_prompt: e.target.value })}
                className="text-[13px]"
              />
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground">Context and sampling</p>
              <div className="grid gap-4 @lg:grid-cols-2">
                <Choice
                  id="ss-overflow"
                  label="Context overflow"
                  value={overflow}
                  options={overflowOptions}
                  onChange={(context_overflow) => update({ context_overflow })}
                  reason={overflowReason}
                  hint="when the conversation outgrows the context"
                />
                <NumberField
                  id="ss-max"
                  label="Max output tokens"
                  value={settings.max_output_tokens}
                  onChange={(max_output_tokens) => update({ max_output_tokens })}
                  min={1}
                  step={1}
                />
                <NumberField
                  id="ss-temperature"
                  label="Temperature"
                  value={settings.temperature}
                  onChange={(temperature) => update({ temperature })}
                  reason={samplingReason}
                  min={0}
                  max={1}
                  step={0.1}
                  hint="0 to 1"
                />
                <NumberField
                  id="ss-top-p"
                  label="Top p"
                  value={settings.top_p}
                  onChange={(top_p) => update({ top_p })}
                  reason={samplingReason}
                  min={0.05}
                  max={1}
                  step={0.05}
                />
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground">Tools the page runs</p>
              <div className="grid gap-3 @lg:grid-cols-2">
                {TOOLS.map((tool) => (
                  <SwitchRow
                    key={tool.name}
                    id={`ss-tool-${tool.name}`}
                    label={<span className="font-mono">{tool.name}</span>}
                    description={tool.description}
                    checked={settings.tools.includes(tool.name)}
                    onChange={(on) =>
                      update({ tools: on ? [...settings.tools, tool.name] : settings.tools.filter((n) => n !== tool.name) })
                    }
                    reason={toolsOff ? "This model takes no tools" : null}
                  />
                ))}
              </div>
              <div className="max-w-sm">
                <Choice
                  id="ss-tool-choice"
                  label="Tool choice"
                  value={enabledTools.some((t) => t.name === settings.tool_choice) ? settings.tool_choice : ""}
                  options={[["", "The model's choice"], ...enabledTools.map((t): [string, string] => [t.name, `always ${t.name}`])]}
                  onChange={(tool_choice) => update({ tool_choice })}
                  reason={!enabledTools.length ? "Turn on a tool first" : null}
                />
              </div>
            </div>

            <SwitchRow
              id="ss-continue"
              label="Continue the last session"
              description={
                previous.length ? `Sends its ${previous.length} exchanges as history.` : "Sends the last session's exchanges as history."
              }
              checked={settings.carry}
              onChange={(carry) => update({ carry })}
              reason={carryReason}
            />
          </fieldset>
        </CollapsibleContent>
      </Collapsible>

      <Card className="gap-0 py-0">
        <div className="flex items-center gap-2 border-b px-4 py-2.5">
          <span className="text-sm font-semibold">Conversation</span>
          {session && session.lines.length > 0 && (
            <Badge variant="secondary" className="text-[11px]">
              {session.lines.filter((l) => l.kind === "speech").length} turns
            </Badge>
          )}
        </div>
        <Transcript
          lines={session?.lines ?? []}
          className="h-[380px] bg-muted/20"
          empty={
            <div className="space-y-1">
              <p className="font-medium text-foreground">Nothing said yet</p>
              <p className="text-xs">Both sides of the conversation appear here as they are spoken.</p>
            </div>
          }
        />
        <div className="flex items-center gap-2 border-t p-2.5">
          <PicturePicker reason={pictureReason} onPick={sendPicture} />
          <div className="min-w-0 flex-1">
            <Why reason={typeReason} className="block">
              <Input
                value={typed}
                disabled={Boolean(typeReason)}
                placeholder="Type to the model mid-session, then Enter"
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !(e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    say();
                  }
                }}
                className="h-8 text-[13px]"
              />
            </Why>
          </div>
          <Button size="icon-sm" onClick={say} disabled={Boolean(typeReason) || !typed.trim()} aria-label="Send the typed text">
            <Send />
          </Button>
        </div>
      </Card>

      {session?.usage && (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Usage</CardTitle>
            <CardDescription className="text-xs">
              Running totals from the gateway's usage frames; one cost event when the session closes.
            </CardDescription>
            <CardAction>
              {live && (
                <span className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                  <span className="size-1.5 animate-pulse rounded-full bg-current" />
                  live
                </span>
              )}
            </CardAction>
          </CardHeader>
          <CardContent>
            <UsageTable usage={session.usage} />
          </CardContent>
        </Card>
      )}

      <Note>
        The echo guard sends silence while the model talks, so through speakers it does not hear itself. With headphones, turn it off to
        interrupt by talking over it. A picture goes to the model as an image frame, scaled to fit 1024 px; ask about it aloud or by typing.
        Continue sends the last session's exchanges as history. The key goes in session.start, since a browser cannot set headers on a
        WebSocket; tags from Acting as go there too. Leaving this screen ends the session.
      </Note>
    </div>
  );
}
