// Every place an engine follows the provider switch. That covers the declared
// engine fields of each endpoint, the conversation's own fields, and the
// screens that hold their engine in their own state. applyProvider moves them
// all at once; servedBy says which screens a provider can serve at all.

import { ENDPOINTS } from "@/endpoints/registry";
import { CONVERSATION_FIELDS } from "@/screens/conversation";
import { S2S_ENGINES, followProvider as followSpeechToSpeech } from "@/screens/speech-to-speech";
import { TRANSCRIPTION_ENGINES, followProvider as followTranscription } from "@/screens/transcription";
import { RELATED_ENGINES } from "@/screens/related";
import { engineFor, offeredEngines } from "@/lib/providers";
import { dependents, initial, useForms, type Raw } from "@/stores/forms";
import { useUi } from "@/stores/ui";
import type { FieldSpec } from "@/endpoints/types";

interface Target {
  endpoint: string;
  offered: readonly string[];
  /** Moves the screen to this engine, or back to its own with none. */
  follow: (engine: string | undefined) => void;
}

// A model names one of its engine's models, so it goes back to the default
// whenever the engine beside it moves.
function modelsOf(fields: readonly FieldSpec[], engineName: string): FieldSpec[] {
  return fields.filter(
    (f) => f.name !== engineName && (f.name === "model" || f.type === "model") && (f.engineField ?? "engine") === engineName,
  );
}

function fieldTargets(endpoint: string, fields: readonly FieldSpec[]): Target[] {
  return fields
    .filter((f) => f.followsProvider)
    .map((field) => ({
      endpoint,
      offered: offeredEngines(field),
      follow: (engine) => {
        const values: Record<string, Raw> = { [field.name]: engine ?? initial(field) };
        Object.assign(values, dependents(fields, field.name));
        for (const model of modelsOf(fields, field.name)) values[model.name] = initial(model);
        useForms.getState().setValues(endpoint, values);
      },
    }));
}

let cached: Target[] | undefined;

// Built on first use: the registry and the screens import each other, and
// none of them is needed until someone switches.
function targets(): Target[] {
  cached ??= [
    ...ENDPOINTS.flatMap((e) => fieldTargets(e.id, e.fields ?? [])),
    ...fieldTargets("conversation", CONVERSATION_FIELDS),
    { endpoint: "speech-to-speech", offered: S2S_ENGINES, follow: followSpeechToSpeech },
    { endpoint: "transcriptions", offered: TRANSCRIPTION_ENGINES, follow: followTranscription },
    // The screen follows the switch itself, while it is open.
    { endpoint: "related", offered: RELATED_ENGINES, follow: () => {} },
  ];
  return cached;
}

/**
 * Calls every screen with this provider, or "" to give each screen back its
 * own engine. A screen the provider has no engine for keeps the one it has.
 */
export function applyProvider(id: string): void {
  useUi.getState().setProvider(id);
  for (const target of targets()) {
    const engine = engineFor(id, target.offered);
    if (id && !engine) continue;
    target.follow(engine);
  }
}

/** Each screen with an engine to follow, and whether this provider can serve it. */
export function servedBy(id: string): Map<string, boolean> {
  const served = new Map<string, boolean>();
  for (const target of targets()) {
    served.set(target.endpoint, served.get(target.endpoint) || Boolean(engineFor(id, target.offered)));
  }
  return served;
}
