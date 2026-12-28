// A dialogue as the form holds it: the turns, and which voice each speaker
// has. The gateway takes both as they are (gateway 3.8.0).

import { parseJson } from "@/lib/format";

export interface Turn {
  speaker: string;
  text: string;
  /** How to say it, such as "whispering". */
  style?: string;
}

export interface Dialogue {
  turns: Turn[];
  speaker_voices: Record<string, string>;
}

/** What a speech form's `speakers` field holds while it takes a script. */
export const SEVERAL = "several";

/** The gateway's limit on a dialogue's texts and styles together. */
export const MAX_CHARACTERS = 20_000;

export function parseDialogue(raw: unknown): Dialogue {
  const held = parseJson<Partial<Dialogue>>(String(raw ?? "")) ?? {};
  return {
    turns: Array.isArray(held.turns) ? held.turns : [],
    speaker_voices: held.speaker_voices && typeof held.speaker_voices === "object" ? held.speaker_voices : {},
  };
}

/** The speakers in the order they first speak. */
export function speakersOf({ turns }: Dialogue): string[] {
  return [...new Set(turns.map((t) => t.speaker.trim()).filter(Boolean))];
}

/** Everyone in the dialogue: those given a voice, then anyone only the lines name. */
export function roster(dialogue: Dialogue): string[] {
  return [...new Set([...Object.keys(dialogue.speaker_voices), ...speakersOf(dialogue)])];
}

/** The lines as one text, to compare with a transcript. */
export const spokenText = (raw: unknown): string =>
  toDialogueRequest(raw)
    .turns.map((t) => t.text)
    .join(" ");

/** Gives a speaker a voice, keeping everyone in their place. */
export function setVoice(dialogue: Dialogue, speaker: string, voice: string): Dialogue {
  const speaker_voices = Object.fromEntries(roster(dialogue).map((s) => [s, s === speaker ? voice : (dialogue.speaker_voices[s] ?? "")]));
  return { ...dialogue, speaker_voices };
}

/** Renames a speaker in the list and on every line; a blank name or someone else's changes nothing. */
export function renameSpeaker(dialogue: Dialogue, from: string, to: string): Dialogue {
  const name = to.trim();
  const people = roster(dialogue);
  if (!name || people.includes(name)) return dialogue;
  return {
    turns: dialogue.turns.map((t) => (t.speaker.trim() === from ? { ...t, speaker: name } : t)),
    speaker_voices: Object.fromEntries(people.map((s) => [s === from ? name : s, dialogue.speaker_voices[s] ?? ""])),
  };
}

/** Adds a speaker with a voice nobody has yet, and an empty line for them. */
export function addSpeaker(dialogue: Dialogue, voices: readonly string[]): Dialogue {
  const people = roster(dialogue);
  let n = people.length + 1;
  while (people.includes(`Speaker ${n}`)) n += 1;
  const name = `Speaker ${n}`;
  const taken = new Set(Object.values(dialogue.speaker_voices));
  const joined = { turns: [...dialogue.turns, { speaker: name, text: "" }], speaker_voices: dialogue.speaker_voices };
  return setVoice(joined, name, voices.find((v) => !taken.has(v)) ?? "");
}

/** Takes a speaker out. Their lines go to the first one left, so no text is lost. */
export function removeSpeaker(dialogue: Dialogue, speaker: string): Dialogue {
  const left = roster(dialogue).filter((s) => s !== speaker);
  if (!left.length) return dialogue;
  return {
    turns: dialogue.turns.map((t) => (t.speaker.trim() === speaker ? { ...t, speaker: left[0] } : t)),
    speaker_voices: Object.fromEntries(left.map((s) => [s, dialogue.speaker_voices[s] ?? ""])),
  };
}

export function characters({ turns }: Dialogue): number {
  return turns.reduce((n, t) => n + t.text.length + (t.style?.length ?? 0), 0);
}

/** The dialogue as the request sends it: blank styles dropped, and voices only for people who speak. */
export function toDialogueRequest(raw: unknown): Dialogue {
  const dialogue = parseDialogue(raw);
  const turns = dialogue.turns
    .filter((t) => t.text.trim())
    .map(({ speaker, text, style }) => ({ speaker: speaker.trim(), text, ...(style?.trim() ? { style: style.trim() } : {}) }));
  const speaker_voices = Object.fromEntries(
    speakersOf({ ...dialogue, turns })
      .filter((s) => dialogue.speaker_voices[s])
      .map((s) => [s, dialogue.speaker_voices[s]]),
  );
  return { turns, speaker_voices };
}

/** Why the gateway would refuse this dialogue, or null. */
export function dialogueProblem(raw: unknown, maxSpeakers?: number): string | null {
  const { turns, speaker_voices } = toDialogueRequest(raw);
  if (!turns.length) return "Write at least one line of dialogue.";
  if (turns.some((t) => !t.speaker)) return "Every line needs a speaker.";
  const speakers = [...new Set(turns.map((t) => t.speaker))];
  const silent = speakers.filter((s) => !speaker_voices[s]);
  if (silent.length) return `Choose a voice for ${silent.join(" and ")}.`;
  if (maxSpeakers && speakers.length > maxSpeakers)
    return `This model speaks for at most ${maxSpeakers} people, and there are ${speakers.length}.`;
  const size = characters({ turns, speaker_voices });
  if (size > MAX_CHARACTERS)
    return `The lines and styles are ${size.toLocaleString("en")} characters together; the limit is ${MAX_CHARACTERS.toLocaleString("en")}.`;
  return null;
}
