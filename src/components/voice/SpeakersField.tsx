// One voice, or several: whether a speech form holds a text or a script. Only
// some models speak for several people, so choosing several moves the form to
// one that does, and moving to a model that cannot goes back to one voice.

import { useEffect } from "react";
import { Segmented } from "@/components/pickers/ChoiceButtons";
import { useCatalog, useVoiceCatalogue, useVoiceQuery } from "@/components/pickers/useChoices";
import { dependents, useForms, type Raw } from "@/stores/forms";
import { SEVERAL } from "@/lib/dialogue";
import type { Catalog, VoiceCatalogue } from "@/lib/choices";
import type { EndpointSpec, FieldSpec } from "@/endpoints/types";

const FLAG = "supports_multi_speaker";

/** A model that speaks for several people: one of this engine's if it has any, else the first the gateway knows. */
export function severalVoicesModel(
  here: VoiceCatalogue | undefined,
  catalog: Catalog | undefined,
): { engine: string; model: string } | null {
  const able = (here?.models ?? []).filter((m) => m.capabilities?.[FLAG]);
  const own = able.find((m) => m.name === here?.default_model) ?? able[0];
  if (own && here?.engine) return { engine: here.engine, model: own.name };
  const found = (catalog?.models ?? [])
    .filter((m) => m.status === "active")
    .flatMap((m) => m.uses.filter((u) => u.speech?.supports_multi_speaker).map((u) => ({ engine: u.engines[0], model: m.model })));
  const isDefault = (f: { engine: string; model: string }) =>
    catalog?.engines.some((e) => e.engine === f.engine && e.default_model === f.model);
  return found.find(isDefault) ?? found[0] ?? null;
}

export function SpeakersField({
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
  const setValues = useForms((s) => s.setValues);
  const { engine, model } = useVoiceQuery(endpoint);
  const here = useVoiceCatalogue(true, { engine, model }).data;
  const able = here ? Boolean(here.capabilities?.[FLAG]) : undefined;
  const catalog = useCatalog(able === false).data;
  const target = able === false ? severalVoicesModel(here, catalog) : null;
  const several = value === SEVERAL;

  // Another engine or model may speak with one voice only. The script is kept for the way back.
  useEffect(() => {
    if (several && able === false) onChange("one");
  }, [several, able, onChange]);

  const pick = (next: string) => {
    if (next !== SEVERAL || !target) return onChange(next);
    const moved: Record<string, Raw> = target.engine === engine ? {} : dependents(endpoint.fields ?? [], "engine");
    setValues(endpoint.id, { ...moved, engine: target.engine, model: target.model, [field.name]: SEVERAL });
  };

  const max = Number(here?.capabilities?.max_speakers) || 2;
  const hint = able
    ? several
      ? "Name the speakers and choose their voices below, then give each line to one of them."
      : `This model can speak as up to ${max} people in one clip, each with their own voice.`
    : target
      ? `The chosen model has one voice at a time. Several voices switches to ${target.model} on ${target.engine}.`
      : able === false
        ? "No model on this gateway speaks for several people."
        : "";

  return (
    <div className="space-y-1.5">
      <Segmented
        id={id}
        value={value}
        onChange={pick}
        choices={[
          { value: "one", label: "One voice" },
          {
            value: SEVERAL,
            label: "Several voices",
            disabled: able === false && !target ? "No model on this gateway speaks for several people" : null,
          },
        ]}
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
