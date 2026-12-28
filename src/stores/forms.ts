// What each endpoint's form holds, kept per endpoint so switching tabs and
// back keeps your edits. A value typed on one tab never leaks into
// another tab with a field of the same name.

import { create } from "zustand";
import { useUi } from "@/stores/ui";
import { engineFor, offeredEngines, providerById } from "@/lib/providers";
import type { EndpointSpec, FieldSpec, FileData, Values } from "@/endpoints/types";

/** A field's raw value as the control holds it. */
export type Raw = string | boolean | FileData[] | null;

interface FormsState {
  forms: Record<string, Record<string, Raw>>;
  setValue: (endpoint: string, name: string, value: Raw) => void;
  setValues: (endpoint: string, values: Record<string, Raw>) => void;
  resetForm: (endpoint: string) => void;
}

export const useForms = create<FormsState>((set) => ({
  forms: {},
  setValue: (endpoint, name, value) => set((s) => ({ forms: { ...s.forms, [endpoint]: { ...s.forms[endpoint], [name]: value } } })),
  setValues: (endpoint, values) => set((s) => ({ forms: { ...s.forms, [endpoint]: { ...s.forms[endpoint], ...values } } })),
  resetForm: (endpoint) =>
    set((s) => {
      const forms = { ...s.forms };
      delete forms[endpoint];
      return { forms };
    }),
}));

export function initial(field: FieldSpec): Raw {
  // An engine that follows the provider starts on the provider's engine, so
  // a reset form keeps it.
  if (field.followsProvider) {
    const engine = engineFor(useUi.getState().provider, offeredEngines(field));
    if (engine) return engine;
  }
  // A Claude model as the default makes no sense once the engine is OpenAI's.
  if (field.defaultFor) {
    const provider = providerById(useUi.getState().provider);
    if (provider && !provider.engines.includes(field.defaultFor)) return "";
  }
  if (field.type === "checkbox") return Boolean(field.value);
  if (field.type === "file") return [];
  if (field.value === null || field.value === undefined) return "";
  return typeof field.value === "object" ? JSON.stringify(field.value, null, 2) : String(field.value);
}

/** Whether every `when` of a field holds, reading its siblings through `valueOf`. */
export function applies(field: FieldSpec, valueOf: (name: string) => Raw): boolean {
  return (field.when ?? []).every(({ field: name, test }) => test.test(String(valueOf(name) ?? "")));
}

/**
 * What to empty when a field changes: a model is one of its engine's, and a
 * voice too. A value left over from another engine would be refused.
 */
export function dependents(fields: readonly FieldSpec[], changed: string): Record<string, Raw> {
  const emptied = fields.filter(
    (f) => f.name !== changed && (f.follows === changed || (f.type === "model" && (f.engineField ?? "engine") === changed)),
  );
  return Object.fromEntries(emptied.map((f) => [f.name, ""]));
}

export function rawOf(endpoint: EndpointSpec, field: FieldSpec): Raw {
  const held = useForms.getState().forms[endpoint.id];
  return held && Object.hasOwn(held, field.name) ? held[field.name] : initial(field);
}

// Raw control values as a request reads them. An empty text box is null,
// numbers are numbers, lines are a list, and JSON stays a string until the body
// is built.
export function read(field: FieldSpec, raw: Raw): unknown {
  switch (field.type) {
    case "file": {
      const files = (raw as FileData[]) || [];
      return field.multiple ? files : (files[0] ?? null);
    }
    case "checkbox":
      return Boolean(raw);
    case "lines":
      return String(raw ?? "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    case "number":
      return raw === "" || raw === null ? null : Number(raw);
    default: {
      const text = String(raw ?? "");
      return text.trim() === "" ? null : text;
    }
  }
}

export function readValues(endpoint: EndpointSpec): Values {
  const values: Values = {};
  const fields = endpoint.fields || [];
  const valueOf = (name: string) => {
    const field = fields.find((f) => f.name === name);
    return field ? rawOf(endpoint, field) : "";
  };
  // A field that does not apply is not sent, whatever it still holds.
  for (const field of fields) values[field.name] = applies(field, valueOf) ? read(field, rawOf(endpoint, field)) : null;
  return values;
}

/** One declared field's raw value and its setter, from the per-endpoint store. */
export function useField(endpoint: EndpointSpec, name: string): [Raw, (value: Raw) => void] {
  const field = (endpoint.fields || []).find((f) => f.name === name) as FieldSpec;
  const held = useForms((s) => {
    const form = s.forms[endpoint.id];
    return form && Object.hasOwn(form, name) ? form[name] : undefined;
  });
  const setValue = useForms((s) => s.setValue);
  return [held === undefined ? rawOf(endpoint, field) : held, (value) => setValue(endpoint.id, name, value)];
}
