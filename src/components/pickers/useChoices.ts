// Where a picker's choices come from: the field's own list, the model
// catalogue for the engine beside it, or the voice catalogue. It can also be
// the gateway's transcription engines, or what this console has already been
// handed.

import { useQuery } from "@tanstack/react-query";
import { useConnection } from "@/stores/connection";
import { useRecents, type RecentKind } from "@/stores/recents";
import { useActingAs, list } from "@/stores/context";
import { applies, initial, useForms } from "@/stores/forms";
import { fetchCatalog, fetchModels } from "@/lib/catalog";
import { freshToday } from "@/lib/pricing";
import { useTranscriptionEngines, voices, type TranscriptionEngines, type VoiceQuery } from "@/lib/voice";
import {
  catalogModelChoices,
  truncated,
  engineChoices,
  formatChoices,
  listChoices,
  localeChoices,
  recentChoices,
  voiceChoices,
  voiceModelChoices,
} from "@/lib/choices";
import { optionPairs } from "./ValueHelpers";
import type { Choice, EndpointSpec, FieldSpec, SourceName } from "@/endpoints/types";

const useBase = () => useConnection((s) => s.baseUrl.trim().replace(/\/$/, ""));

export function useModels(engine: string) {
  const base = useBase();
  return useQuery({
    queryKey: ["models", base, engine],
    queryFn: () => fetchModels(base, engine),
    enabled: Boolean(engine) && engine !== "auto",
    staleTime: freshToday(5 * 60_000),
  });
}

/** Every engine and model the gateway knows, for every capability; "Not found" on a gateway before 3.1.0. */
export function useCatalog(enabled = true) {
  const base = useBase();
  return useQuery({ queryKey: ["catalog", base], queryFn: () => fetchCatalog(base), enabled, staleTime: freshToday(30 * 60_000) });
}

/** One engine's voice catalogue for one speech model; "" asks for the deployment's defaults. */
export function useVoiceCatalogue(enabled = true, { engine = "", model = "", locale = "", all = Boolean(locale) }: VoiceQuery = {}) {
  const base = useBase();
  return useQuery({
    queryKey: ["voices", base, engine, model, locale, all],
    queryFn: () => voices({ engine, model, locale, all }),
    enabled,
    staleTime: freshToday(5 * 60_000),
  });
}

// An engine can list one voice per language, thousands in all, and the
// gateway sends the first page. English is asked for then, and the other
// languages stay a choice away.
const FIRST_LOCALE = "en-US";

/** The voices to offer: the page for the chosen language, or the whole list where it fits one page. */
export function useVoices(enabled: boolean, query: VoiceQuery) {
  const whole = useVoiceCatalogue(enabled, { engine: query.engine, model: query.model });
  const locale = query.locale || (whole.data && truncated(whole.data) ? FIRST_LOCALE : "");
  const page = useVoiceCatalogue(enabled && Boolean(locale), { ...query, locale });
  return { data: locale ? page.data : whole.data, isFetching: whole.isFetching || page.isFetching };
}

/**
 * The voice engine, speech model, and language a form has chosen. Its voices,
 * formats, and capabilities follow them.
 */
export function useVoiceQuery(endpoint: EndpointSpec): Required<Omit<VoiceQuery, "all">> {
  const fields = endpoint.fields || [];
  const speaks = fields.find((f) => f.source === "voice-models");
  const engine = useSibling(endpoint, speaks ? "engine" : "", "").trim();
  const model = useSibling(endpoint, speaks?.name ?? "", "").trim();
  const locale = useSibling(endpoint, fields.some((f) => f.name === "voice_locale") ? "voice_locale" : "", "").trim();
  return { engine, model, locale };
}

function transcriptionChoices(body: TranscriptionEngines | undefined): Choice[] {
  if (!body) return [];
  const ready = new Set(body.available ?? body.engines);
  return engineChoices(body.engines).map((c) => ({
    ...c,
    disabled: ready.has(c.value) ? null : "Configured, but not reachable from this deployment",
  }));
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
  const named = engine.trim() || field.engine || "";
  const models = useModels(field.type === "model" && !field.capability ? named : "");
  const catalog = useCatalog(Boolean(field.capability));
  const wantsVoices = source === "voices" || source === "audio-formats" || source === "locales" || source === "voice-models";
  const query = useVoiceQuery(endpoint);
  const condition = useSibling(endpoint, field.needsWhile?.field ?? "");
  const needs = field.needsWhile?.test.test(condition) ? field.needsWhile.needs : field.needs;
  const catalogue = useVoiceCatalogue(wantsVoices && source !== "voices", {
    engine: query.engine,
    model: query.model,
    all: source === "locales",
  });
  const spoken = useVoices(source === "voices", query);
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
  if (field.capability) return { choices: catalogModelChoices(catalog.data ?? null, field.capability, named), loading: catalog.isFetching };
  if (field.type === "model") return { choices: models.data ?? [], loading: models.isFetching };
  if (field.type === "engine") return { choices: engineChoices(optionPairs(field.options).map(([v]) => v)), loading: false };
  if (source === "voices") return { choices: voiceChoices(spoken.data ?? null), loading: spoken.isFetching };
  if (source === "voice-models") return { choices: voiceModelChoices(catalogue.data ?? null, needs), loading: catalogue.isFetching };
  if (source === "audio-formats") return { choices: formatChoices(catalogue.data ?? null), loading: catalogue.isFetching };
  if (source === "locales") return { choices: localeChoices(catalogue.data ?? null), loading: catalogue.isFetching };
  if (source === "transcription-engines") return { choices: transcriptionChoices(transcription.data), loading: transcription.isFetching };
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

/** Whether the form's other values leave this field in the request. */
export function useApplies(endpoint: EndpointSpec, field: FieldSpec): boolean {
  return useForms((s) => {
    const held = s.forms[endpoint.id];
    return applies(field, (name) => {
      if (held && Object.hasOwn(held, name)) return held[name];
      const other = (endpoint.fields || []).find((f) => f.name === name);
      return other ? initial(other) : "";
    });
  });
}

/** Why the deployment rules this field out for the chosen model, or null when it does not. */
export function useGate(endpoint: EndpointSpec, field: FieldSpec): string | null {
  const { engine, model } = useVoiceQuery(endpoint);
  const catalogue = useVoiceCatalogue(Boolean(field.gate), { engine, model });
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
  const { engine, model } = useVoiceQuery(endpoint);
  const catalogue = useVoiceCatalogue(Boolean(field.rangeFrom), { engine, model });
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
