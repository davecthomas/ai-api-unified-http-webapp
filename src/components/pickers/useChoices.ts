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
import { engineChoices, formatChoices, listChoices, localeChoices, recentChoices, voiceChoices } from "@/lib/choices";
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

export function useVoiceCatalogue(enabled = true) {
  const base = useBase();
  return useQuery({ queryKey: ["voices", base], queryFn: voices, enabled, staleTime: 5 * 60_000 });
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
  const wantsVoices = source === "voices" || source === "audio-formats" || source === "locales";
  const catalogue = useVoiceCatalogue(wantsVoices);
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

/** Why the deployment rules this field out, or null when it does not. */
export function useGate(field: FieldSpec): string | null {
  const catalogue = useVoiceCatalogue(field.gate?.source === "voice-capabilities");
  if (!field.gate) return null;
  const caps = catalogue.data?.capabilities;
  if (!caps) return null;
  return caps[field.gate.flag] === false ? field.gate.reason.replace("{engine}", catalogue.data?.engine ?? "this engine") : null;
}
