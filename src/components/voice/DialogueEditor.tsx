// A script for several voices: the speakers with a voice each, then the lines,
// each given to one of them.

import { useState } from "react";
import { Loader2, Play, Plus, Square, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Why } from "@/components/app/Why";
import { Combobox } from "@/components/pickers/Combobox";
import { TemplateChips } from "@/components/pickers/ValueHelpers";
import { useVoiceCatalogue, useVoiceQuery, useVoices } from "@/components/pickers/useChoices";
import {
  addSpeaker,
  characters,
  dialogueProblem,
  MAX_CHARACTERS,
  parseDialogue,
  removeSpeaker,
  renameSpeaker,
  roster,
  setVoice,
  type Dialogue,
  type Turn,
} from "@/lib/dialogue";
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
  const people = roster(dialogue);
  const voices = voiceChoices(spoken.data ?? null);
  const max = typeof caps?.max_speakers === "number" ? caps.max_speakers : undefined;
  const problem = dialogueProblem(value, max);
  const size = characters(dialogue);

  const save = (next: Dialogue) => onChange(JSON.stringify(next, null, 2));
  const editTurn = (i: number, patch: Partial<Turn>) =>
    save({ ...dialogue, turns: dialogue.turns.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  // Lines usually alternate, so a new one goes to whoever did not speak last.
  const addLine = () => {
    const last = dialogue.turns.at(-1)?.speaker.trim();
    save({ ...dialogue, turns: [...dialogue.turns, { speaker: people.find((s) => s !== last) ?? people[0] ?? "", text: "" }] });
  };
  const full = max !== undefined && people.length >= max;
  const linesOf = (speaker: string) => dialogue.turns.filter((t) => t.speaker.trim() === speaker && t.text.trim()).length;

  return (
    <div id={id} className="space-y-4">
      {field.templates && <TemplateChips templates={field.templates} value={value} onPick={(v) => onChange(v)} />}

      <section aria-label="Speakers" className="space-y-2">
        <Heading title="Speakers and their voices" aside={max ? `${people.length} of ${max}` : ""} />
        <div className="grid grid-cols-1 gap-2 @lg:grid-cols-2">
          {people.map((speaker, i) => {
            const voice = dialogue.speaker_voices[speaker] ?? "";
            const picked = voices.find((v) => v.value === voice);
            const playing = Boolean(voice) && sampler.playing === voice;
            const lines = linesOf(speaker);
            return (
              <div key={i} className="space-y-1.5 rounded-lg border bg-card/40 p-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={cn("size-2 shrink-0 rounded-full", TINTS[i % TINTS.length])} />
                  <NameInput
                    name={speaker}
                    label={`Speaker ${i + 1}: name`}
                    taken={people}
                    onRename={(name) => save(renameSpeaker(dialogue, speaker, name))}
                  />
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular">
                    {lines ? `${lines} line${lines === 1 ? "" : "s"}` : "no lines yet"}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={people.length <= 1}
                    aria-label={`Remove ${speaker}`}
                    title="Remove this speaker; their lines go to the first one left"
                    onClick={() => save(removeSpeaker(dialogue, speaker))}
                  >
                    <X />
                  </Button>
                </div>
                <div className="flex items-center gap-1.5">
                  <Combobox
                    id={`${id}-voice-${i}`}
                    value={voice}
                    onChange={(v) => save(setVoice(dialogue, speaker, v))}
                    choices={voices}
                    loading={spoken.isFetching}
                    placeholder={`Choose ${speaker}'s voice`}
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
        <Why reason={full ? `This model speaks for at most ${max} people` : null} className="inline-block">
          <Button
            variant="outline"
            size="xs"
            disabled={full}
            onClick={() =>
              save(
                addSpeaker(
                  dialogue,
                  voices.map((v) => v.value),
                ),
              )
            }
          >
            <UserPlus /> Add a speaker
          </Button>
        </Why>
      </section>

      <section aria-label="Lines" className="space-y-2">
        <Heading title="Lines, in the order they are spoken" />
        <ol className="space-y-2">
          {dialogue.turns.map((turn, i) => {
            const speaker = turn.speaker.trim();
            const at = people.indexOf(speaker);
            return (
              <li key={i} className="relative overflow-hidden rounded-lg border bg-card/40 p-2.5 pl-4">
                <span className={cn("absolute inset-y-0 left-0 w-1", at < 0 ? "bg-muted" : TINTS[at % TINTS.length])} />
                <div className="flex items-center gap-1.5">
                  <Select value={speaker} onValueChange={(v) => editTurn(i, { speaker: v })}>
                    <SelectTrigger aria-label={`Line ${i + 1}: who says it`} className="w-32 shrink-0 text-[13px] font-medium">
                      <SelectValue placeholder="Who says it" />
                    </SelectTrigger>
                    <SelectContent>
                      {people.map((s, n) => (
                        <SelectItem key={s} value={s} className="text-[13px]">
                          <span className={cn("size-2 shrink-0 rounded-full", TINTS[n % TINTS.length])} />
                          <span className="truncate">{s}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={turn.style ?? ""}
                    aria-label={`Line ${i + 1}: how to say it`}
                    placeholder="How to say it"
                    onChange={(e) => editTurn(i, { style: e.target.value })}
                    className="h-8 min-w-0 flex-1 text-[13px] text-muted-foreground italic"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={dialogue.turns.length <= 1}
                    aria-label={`Remove line ${i + 1}`}
                    onClick={() => save({ ...dialogue, turns: dialogue.turns.filter((_, j) => j !== i) })}
                  >
                    <X />
                  </Button>
                </div>
                <Textarea
                  value={turn.text}
                  rows={2}
                  aria-label={`Line ${i + 1}: what they say`}
                  placeholder={speaker ? `What ${speaker} says` : "What they say"}
                  onChange={(e) => editTurn(i, { text: e.target.value })}
                  className="mt-1.5 min-h-0 resize-y text-[13px]"
                />
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Button variant="outline" size="xs" onClick={addLine}>
            <Plus /> Add a line
          </Button>
          <span className="text-xs text-muted-foreground tabular">
            {size.toLocaleString()} of {MAX_CHARACTERS.toLocaleString()} characters
          </span>
          {problem && <span className="text-xs text-amber-600 dark:text-amber-400">{problem}</span>}
        </div>
      </section>
    </div>
  );
}

function Heading({ title, aside }: { title: string; aside?: string }) {
  return (
    <p className="flex items-baseline gap-2 text-xs font-medium text-muted-foreground">
      {title}
      {aside && <span className="font-normal tabular">{aside}</span>}
    </p>
  );
}

/** A speaker's name, taken when you leave the box: half a name would match nobody's lines. */
function NameInput({
  name,
  label,
  taken,
  onRename,
}: {
  name: string;
  label: string;
  taken: readonly string[];
  onRename: (name: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const next = draft?.trim() ?? name;
  const clash = next !== name && taken.includes(next);
  const commit = () => {
    if (next && next !== name && !clash) onRename(next);
    setDraft(null);
  };
  return (
    <Input
      value={draft ?? name}
      aria-label={label}
      aria-invalid={clash || undefined}
      title={clash ? "Another speaker has this name" : undefined}
      maxLength={200}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(null);
      }}
      className="h-8 min-w-0 flex-1 text-[13px] font-medium"
    />
  );
}
