// A script for several voices: each speaker's voice first, then the lines.
// The speakers are whoever the lines name, so a new name asks for a voice.

import { Loader2, Play, Plus, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/pickers/Combobox";
import { TemplateChips } from "@/components/pickers/ValueHelpers";
import { useVoiceCatalogue, useVoiceQuery, useVoices } from "@/components/pickers/useChoices";
import { characters, dialogueProblem, MAX_CHARACTERS, parseDialogue, speakersOf, type Dialogue, type Turn } from "@/lib/dialogue";
import { voiceChoices } from "@/lib/choices";
import { cn } from "@/lib/utils";
import { useSampler } from "./useSampler";
import type { EndpointSpec, FieldSpec } from "@/endpoints/types";

// A colour per speaker, so a reader sees who talks at a glance.
const TINTS = ["bg-primary", "bg-amber-500", "bg-emerald-500", "bg-rose-500", "bg-sky-500", "bg-violet-500"];

export function DialogueEditor({
  endpoint,
  field,
  id,
  value,
  onChange,
}: {
  endpoint: EndpointSpec;
  field: FieldSpec;
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const query = useVoiceQuery(endpoint);
  const spoken = useVoices(true, query);
  const caps = useVoiceCatalogue(true, { engine: query.engine, model: query.model }).data?.capabilities;
  const sampler = useSampler(query);
  const dialogue = parseDialogue(value);
  const speakers = speakersOf(dialogue);
  const voices = voiceChoices(spoken.data ?? null);
  const max = typeof caps?.max_speakers === "number" ? caps.max_speakers : undefined;
  const problem = dialogueProblem(value, max);
  const size = characters(dialogue);

  const save = (patch: Partial<Dialogue>) => onChange(JSON.stringify({ ...dialogue, ...patch }, null, 2));
  const editTurn = (i: number, patch: Partial<Turn>) => save({ turns: dialogue.turns.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  // A renamed speaker keeps their voice, once no line still uses the old name.
  const rename = (i: number, speaker: string) => {
    const old = dialogue.turns[i].speaker.trim();
    const turns = dialogue.turns.map((t, j) => (j === i ? { ...t, speaker } : t));
    const held = dialogue.speaker_voices[old];
    const next = speaker.trim();
    const moved = held && next && !dialogue.speaker_voices[next] && !turns.some((t) => t.speaker.trim() === old);
    save({ turns, ...(moved ? { speaker_voices: { ...dialogue.speaker_voices, [next]: held } } : {}) });
  };
  // Lines usually alternate, so a new one goes to whoever did not speak last.
  const add = () => {
    const last = dialogue.turns.at(-1)?.speaker.trim();
    const speaker = speakers.find((s) => s !== last) ?? (speakers.length ? `Speaker ${speakers.length + 1}` : "Speaker 1");
    save({ turns: [...dialogue.turns, { speaker, text: "" }] });
  };

  return (
    <div id={id} className="space-y-3">
      {field.templates && <TemplateChips templates={field.templates} value={value} onPick={(v) => onChange(v)} />}

      {speakers.length > 0 && (
        <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2">
          {speakers.map((speaker, i) => {
            const voice = dialogue.speaker_voices[speaker] ?? "";
            const picked = voices.find((v) => v.value === voice);
            const playing = Boolean(voice) && sampler.playing === voice;
            return (
              <div key={speaker} className="space-y-1.5 rounded-lg border bg-card/40 p-2.5">
                <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium">
                  <span className={cn("size-2 shrink-0 rounded-full", TINTS[i % TINTS.length])} />
                  <span className="truncate">{speaker}</span>
                </p>
                <div className="flex items-center gap-1.5">
                  <Combobox
                    id={`${id}-voice-${i}`}
                    value={voice}
                    onChange={(v) => save({ speaker_voices: { ...dialogue.speaker_voices, [speaker]: v } })}
                    choices={voices}
                    loading={spoken.isFetching}
                    placeholder="Choose a voice"
                    className="min-w-0 flex-1"
                  />
                  <Button
                    variant="secondary"
                    size="icon-sm"
                    disabled={!voice || sampler.loading !== null}
                    aria-label={playing ? `Stop ${voice}` : `Hear ${speaker}'s voice`}
                    title="Hear a sample (one short speech call)"
                    onClick={() => sampler.play(picked ?? { value: voice, label: voice })}
                  >
                    {sampler.loading === voice && voice ? <Loader2 className="animate-spin" /> : playing ? <Square /> : <Play />}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ol className="space-y-2">
        {dialogue.turns.map((turn, i) => {
          const at = speakers.indexOf(turn.speaker.trim());
          return (
            <li key={i} className="relative overflow-hidden rounded-lg border bg-card/40 p-2.5 pl-4">
              <span className={cn("absolute inset-y-0 left-0 w-1", at < 0 ? "bg-muted" : TINTS[at % TINTS.length])} />
              <div className="flex items-center gap-1.5">
                <Input
                  value={turn.speaker}
                  aria-label={`Line ${i + 1}: speaker`}
                  placeholder="Speaker"
                  maxLength={200}
                  onChange={(e) => rename(i, e.target.value)}
                  className="h-8 w-28 shrink-0 text-[13px] font-medium"
                />
                <Input
                  value={turn.style ?? ""}
                  aria-label={`Line ${i + 1}: how to say it`}
                  placeholder="How to say it (optional)"
                  onChange={(e) => editTurn(i, { style: e.target.value })}
                  className="h-8 min-w-0 flex-1 text-[13px] text-muted-foreground italic"
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={dialogue.turns.length <= 1}
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => save({ turns: dialogue.turns.filter((_, j) => j !== i) })}
                >
                  <X />
                </Button>
              </div>
              <Textarea
                value={turn.text}
                rows={2}
                aria-label={`Line ${i + 1}: what they say`}
                placeholder="What they say"
                onChange={(e) => editTurn(i, { text: e.target.value })}
                className="mt-1.5 min-h-0 resize-y text-[13px]"
              />
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Button variant="outline" size="xs" onClick={add}>
          <Plus /> Add a line
        </Button>
        <span className="text-xs text-muted-foreground tabular">
          {size.toLocaleString()} of {MAX_CHARACTERS.toLocaleString()} characters
          {max ? ` · up to ${max} speaker${max === 1 ? "" : "s"}` : ""}
        </span>
        {problem && <span className="text-xs text-amber-600 dark:text-amber-400">{problem}</span>}
      </div>
    </div>
  );
}
