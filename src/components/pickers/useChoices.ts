// Where a picker's choices come from: the field's own list, the model
// catalogue for the engine beside it, the voice catalogue, the gateway's
// transcription engines, or what this console has already been handed.

import { useQuery } from "@tanstack/react-query";
import { useConnection, connection } from "@/stores/connection";
import { useRecents, type RecentKind } from "@/stores/recents";
import { useActingAs, list } from "@/stores/context";
import { useForms } from "@/stores/forms";
import { fetchModels } from "@/lib/catalog";
import { voices } from "@/lib/voice";
import { engineChoices, formatChoices, listChoices, localeChoices, recentChoices, voiceChoices, voiceModelChoices } from "@/lib/choices";
import { optionPairs } from "./ValueHelpers";
import type { Choice, EndpointSpec, FieldSpec, SourceName } from "@/endpoints/types";

const useBase = () => useConnection((s) => s.baseUrl.trim().replace(/\/$/, ""));

export function useModels(engine: string) {
  const base = useBase();
  return useQuery({
    queryKey: ["models", base, engine],
    queryFn: () => fetchModels(base, engine),
    enabled: Boolean(engine) && engine !== "auto",
    staleTime: 5 * 60_000,
  });
}

/** The voice catalogue for one speech model; "" asks for the deployment's default. */
export function useVoiceCatalogue(enabled = true, model = "") {
  const base = useBase();
  return useQuery({ queryKey: ["voices", base, model], queryFn: () => voices(model), enabled, staleTime: 5 * 60_000 });
}

/**
 * The speech model a form has chosen: its own field fed by the voice-model
 * catalogue, so its voices, formats, and capabilities follow the choice.
 */
export function useVoiceModel(endpoint: EndpointSpec): string {
  const has = (endpoint.fields || []).some((f) => f.source === "voice-models");
  return useSibling(endpoint, has ? (endpoint.fields || []).find((f) => f.source === "voice-models")!.name : "", "").trim();
}

function useTranscriptionEngines(enabled: boolean) {
  const base = useBase();
  return useQuery({
    queryKey: ["transcription-engines", base],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Choice[]> => {
      const r = await fetch(`${base}/v1/transcriptions/engines`, { headers: { authorization: `Bearer ${connection.apiKey()}` } });
      if (!r.ok) return [];
      const body = (await r.json()) as { engines: string[]; available?: string[] };
      const ready = new Set(body.available ?? body.engines);
      return engineChoices(body.engines).map((c) => ({
        ...c,
        disabled: ready.has(c.value) ? null : "Configured, but not reachable from this deployment",
      }));
    },
  });
}

const RECENT: Partial<Record<SourceName, RecentKind>> = {
  "recent-artifacts": "artifact",
  "recent-batches": "batch",
  "recent-videos": "video",
  "recent-runs": "run",
  "recent-users": "user",
  "recent-profiles": "profile",
};

/** The value another field of the same form holds, as the control sees it. */
export function useSibling(endpoint: EndpointSpec, name: string, fallback = ""): string {
  const field = (endpoint.fields || []).find((f) => f.name === name);
  return useForms((s) => {
    const held = s.forms[endpoint.id];
    if (held && Object.hasOwn(held, name)) return String(held[name] ?? "");
    return field ? String(field.value ?? "") : fallback;
  });
}

export function useChoices(endpoint: EndpointSpec, field: FieldSpec): { choices: Choice[]; loading: boolean } {
  const source = field.source;
  const engine = useSibling(endpoint, field.engineField || "engine", field.engine || "");
  const models = useModels(field.type === "model" ? engine.trim() || field.engine || "" : "");
  const wantsVoices = source === "voices" || source === "audio-formats" || source === "locales" || source === "voice-models";
  const model = useVoiceModel(endpoint);
  const catalogue = useVoiceCatalogue(wantsVoices, model);
  const transcription = useTranscriptionEngines(source === "transcription-engines");
  const recents = useRecents((s) => s.items);
  const customers = useActingAs((s) => s.customers);
  const suggested = useQuery({
    queryKey: ["suggest", endpoint.id, field.name],
    queryFn: () => (field.suggest ? field.suggest() : Promise.resolve([])),
    enabled: Boolean(field.suggest) && !field.choices,
    staleTime: 5 * 60_000,
  });
  const projects = useActingAs((s) => s.projects);

  if (field.choices) return { choices: [...field.choices], loading: false };
  if (field.type === "model") return { choices: models.data ?? [], loading: models.isFetching };
  if (field.type === "engine") return { choices: engineChoices(optionPairs(field.options).map(([v]) => v)), loading: false };
  if (source === "voices") return { choices: voiceChoices(catalogue.data ?? null), loading: catalogue.isFetching };
  if (source === "voice-models") return { choices: voiceModelChoices(catalogue.data ?? null), loading: catalogue.isFetching };
  if (source === "audio-formats") return { choices: formatChoices(catalogue.data ?? null), loading: catalogue.isFetching };
  if (source === "locales") return { choices: localeChoices(catalogue.data ?? null), loading: catalogue.isFetching };
  if (source === "transcription-engines") return { choices: transcription.data ?? [], loading: transcription.isFetching };
  if (source === "customers") return { choices: listChoices(list(customers), "from Acting as"), loading: false };
  if (source === "projects") return { choices: listChoices(list(projects), "from Acting as"), loading: false };
  const kind = source ? RECENT[source] : undefined;
  if (kind) return { choices: recentChoices(recents, kind), loading: false };
  if (field.suggest)
    return {
      choices: (suggested.data ?? []).map((x) => ({ value: x.value, label: x.value, description: x.label })),
      loading: suggested.isFetching,
    };
  if (field.options) return { choices: optionPairs(field.options).map(([value, label]) => ({ value, label })), loading: false };
  return { choices: [], loading: false };
}

/** Why the deployment rules this field out for the chosen model, or null when it does not. */
export function useGate(endpoint: EndpointSpec, field: FieldSpec): string | null {
  const model = useVoiceModel(endpoint);
  const catalogue = useVoiceCatalogue(Boolean(field.gate), model);
  const gate = field.gate;
  const data = catalogue.data;
  if (!gate || !data) return null;
  const held = gate.source === "voice-catalogue" ? (data as unknown as Record<string, unknown>)[gate.flag] : data.capabilities?.[gate.flag];
  // A capability is ruled out only when reported false. A catalogue flag must
  // be reported true: a gateway older than 1.46.0 has no model to choose.
  if (gate.source === "voice-catalogue" ? held === true : held !== false) return null;
  return gate.reason.replaceAll("{engine}", data.engine ?? "this engine").replaceAll("{model}", data.model ?? model ?? "chosen");
}

/** A slider's range, narrowed to what the chosen speech model accepts. */
export function useRange(endpoint: EndpointSpec, field: FieldSpec): FieldSpec["range"] {
  const model = useVoiceModel(endpoint);
  const catalogue = useVoiceCatalogue(Boolean(field.rangeFrom), model);
  const caps = catalogue.data?.capabilities;
  if (!field.range || !field.rangeFrom || !caps) return field.range;
  const min = Number(caps[field.rangeFrom.min]);
  const max = Number(caps[field.rangeFrom.max]);
  return {
    ...field.range,
    min: Number.isFinite(min) && min > 0 ? min : field.range.min,
    max: Number.isFinite(max) && max > 0 ? max : field.range.max,
  };
}
