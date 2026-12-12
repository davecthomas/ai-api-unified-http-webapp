// Engine and model pickers for screens that hold their own state. Every
// model picker shares one cached catalogue per base URL and engine, and
// shows each model with its price and whether it is being retired.

import { Combobox } from "@/components/pickers/Combobox";
import { useModels } from "@/components/pickers/useChoices";
import { engineChoices } from "@/lib/choices";

export { useModels } from "@/components/pickers/useChoices";

export function ModelInput({
  id,
  engine,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  engine: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const query = useModels(engine);
  return (
    <Combobox
      id={id}
      value={value}
      onChange={(v) => onChange(v)}
      choices={query.data ?? []}
      loading={query.isFetching}
      clearable
      placeholder={placeholder || (engine === "auto" ? "the router picks" : "the engine's default model")}
    />
  );
}

export function EngineInput({
  id,
  engines,
  value,
  onChange,
  placeholder = "Choose an engine",
}: {
  id: string;
  engines: readonly string[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return <Combobox id={id} value={value} onChange={(v) => onChange(v)} choices={engineChoices(engines)} placeholder={placeholder} />;
}
