// Voices as cards a person can choose by ear: name, gender, accent, and a
// play button that has the voice introduce itself. Large catalogues get a
// search box and gender and language filters.

import { useMemo, useRef, useState } from "react";
import { Check, Loader2, Play, Search, Square } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Badges } from "./Combobox";
import { previewVoice } from "@/lib/voice";
import { failureLine } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { Choice } from "@/endpoints/types";

const SEARCH_FROM = 12;

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  choices: Choice[];
  loading?: boolean;
  /** Offer a play button; off where the voices are not text-to-speech voices. */
  preview?: boolean;
  /** What happens with no voice chosen, when the catalogue marks no default. */
  defaultLabel?: string;
  /** The speech model the previews speak with; "" for the deployment's default. */
  model?: string;
}

function useSampler(model: string) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  const stop = () => {
    audio.current?.pause();
    setPlaying(null);
  };
  const play = async (voice: Choice) => {
    if (playing === voice.value) return stop();
    stop();
    setLoading(voice.value);
    try {
      const url = await previewVoice(voice.value, voice.label, model);
      const el = new Audio(url);
      audio.current = el;
      el.onended = () => setPlaying(null);
      setPlaying(voice.value);
      await el.play();
    } catch (error) {
      toast.error(`Could not play ${voice.label}`, { description: failureLine(error) });
      setPlaying(null);
    } finally {
      setLoading(null);
    }
  };
  return { play, playing, loading };
}

export function VoicePicker({ id, value, onChange, choices, loading, preview = true, defaultLabel, model = "" }: Props) {
  const [query, setQuery] = useState("");
  const [gender, setGender] = useState("");
  const [locale, setLocale] = useState("");
  const sampler = useSampler(model);

  const genders = useMemo(() => [...new Set(choices.map((c) => c.meta?.gender).filter(Boolean))] as string[], [choices]);
  const locales = useMemo(() => [...new Set(choices.map((c) => c.group).filter(Boolean))] as string[], [choices]);
  const big = choices.length > SEARCH_FROM;

  const shown = choices.filter((c) => {
    if (gender && c.meta?.gender !== gender) return false;
    if (locale && c.group !== locale) return false;
    const q = query.trim().toLowerCase();
    return !q || [c.label, c.value, c.description, c.group].some((s) => s?.toLowerCase().includes(q));
  });

  if (loading && !choices.length) {
    return (
      <div className="grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-lg" />
        ))}
      </div>
    );
  }
  if (!choices.length) {
    return (
      <p className="text-sm text-muted-foreground">
        The gateway listed no voices. Check the connection, or leave it to the deployment's default.
      </p>
    );
  }

  return (
    <div id={id} className="space-y-2.5">
      {(big || genders.length > 1 || locales.length > 1) && (
        <div className="flex flex-wrap items-center gap-2">
          {big && (
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${choices.length} voices`}
                className="h-8 pl-8 text-[13px]"
              />
            </div>
          )}
          {genders.length > 1 && (
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              value={gender || "any"}
              onValueChange={(v) => v && setGender(v === "any" ? "" : v)}
            >
              <ToggleGroupItem value="any" className="px-2.5 text-xs">
                Any
              </ToggleGroupItem>
              {genders.map((g) => (
                <ToggleGroupItem key={g} value={g} className="px-2.5 text-xs capitalize">
                  {g}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
          {locales.length > 1 && (
            <select
              aria-label="Language"
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              className="h-8 rounded-md border border-input bg-transparent px-2 text-xs dark:bg-input/30"
            >
              <option value="">Every language</option>
              {locales.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <div role="radiogroup" className={cn("grid gap-2 @md:grid-cols-2 @3xl:grid-cols-3", big && "max-h-96 overflow-y-auto pr-1")}>
        {shown.map((c) => {
          const on = c.value === value;
          const busy = sampler.loading === c.value;
          const playing = sampler.playing === c.value;
          return (
            <div
              key={c.value}
              className={cn(
                "group/voice flex items-center gap-3 rounded-lg border border-input bg-card/40 p-2.5 transition-colors",
                on ? "border-primary bg-primary/5 ring-1 ring-primary/40" : "hover:border-primary/40 hover:bg-accent/40",
              )}
            >
              {preview && (
                <Button
                  type="button"
                  variant={playing ? "default" : "secondary"}
                  size="icon"
                  className="size-9 shrink-0 rounded-full"
                  aria-label={playing ? `Stop ${c.label}` : `Hear ${c.label}`}
                  title={playing ? "Stop" : "Hear a sample (one short speech call)"}
                  onClick={() => sampler.play(c)}
                >
                  {busy ? (
                    <Loader2 className="animate-spin" />
                  ) : playing ? (
                    <Square className="size-3.5" />
                  ) : (
                    <Play className="ml-0.5 size-3.5" />
                  )}
                </Button>
              )}
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(on ? "" : c.value)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{c.label}</span>
                    <Badges badges={c.badges} />
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[c.description, locales.length > 1 ? c.group : ""].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Check className={cn("size-4 shrink-0 text-primary", on ? "opacity-100" : "opacity-0")} />
              </button>
            </div>
          );
        })}
        {!shown.length && <p className="text-sm text-muted-foreground">No voice matches.</p>}
      </div>
      <p className="text-xs text-muted-foreground">
        {value
          ? `Speaking as ${choices.find((c) => c.value === value)?.label ?? value}. Choose it again to go back to the default.`
          : `No voice chosen: the deployment's default (${choices.find((c) => c.badges?.includes("default"))?.label ?? defaultLabel ?? "its own"}) speaks.`}
      </p>
    </div>
  );
}
