// A model field that suggests from the gateway's catalog for an engine. Every
// model field shares one cached catalog per base URL and engine.

import { useQuery } from "@tanstack/react-query";
import { SuggestInput } from "./SuggestInput";
import { fetchModels } from "@/lib/catalog";
import { useConnection } from "@/stores/connection";

export function useModels(engine: string) {
  const base = useConnection((s) => s.baseUrl.trim().replace(/\/$/, ""));
  return useQuery({
    queryKey: ["models", base, engine],
    queryFn: () => fetchModels(base, engine),
    enabled: Boolean(engine),
    staleTime: 5 * 60_000,
  });
}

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
    <SuggestInput
      id={id}
      value={value}
      onChange={onChange}
      suggestions={query.data || []}
      loading={query.isFetching}
      placeholder={placeholder || "engine default"}
    />
  );
}
