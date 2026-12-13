// The chosen model's built-in tools, read from the gateway and kept for five
// minutes, plus the icon each kind is drawn with. An icon is decoration: a
// kind with none of its own gets the wrench, so a new kind still draws.

import { useQuery, useQueries } from "@tanstack/react-query";
import {
  Brain,
  FileDiff,
  FilePen,
  FileText,
  Globe,
  GraduationCap,
  Image,
  Library,
  MapPin,
  PackageSearch,
  Plug,
  SquareTerminal,
  Terminal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useConnection } from "@/stores/connection";
import { fetchModelTools } from "@/lib/builtin-tools";

const useBase = () => useConnection((s) => s.baseUrl.trim().replace(/\/$/, ""));

const usable = (engine: string) => Boolean(engine) && engine !== "auto";

export function useModelTools(engine: string, model: string) {
  const base = useBase();
  return useQuery({
    queryKey: ["model-tools", base, engine, model],
    queryFn: () => fetchModelTools(base, engine, model),
    enabled: usable(engine),
    staleTime: 5 * 60_000,
  });
}

/** Every engine's default model, for the comparison table. */
export function useEngineTools(engines: readonly string[], enabled: boolean) {
  const base = useBase();
  return useQueries({
    queries: engines.map((engine) => ({
      queryKey: ["model-tools", base, engine, ""],
      queryFn: () => fetchModelTools(base, engine, ""),
      enabled: enabled && usable(engine),
      staleTime: 5 * 60_000,
    })),
  });
}

const ICONS: Record<string, LucideIcon> = {
  web_search: Globe,
  web_fetch: FileText,
  code_execution: SquareTerminal,
  image_generation: Image,
  maps: MapPin,
  file_search: Library,
  mcp: Plug,
  tool_search: PackageSearch,
  advisor: GraduationCap,
  // Kinds the caller runs.
  shell: Terminal,
  text_editor: FilePen,
  memory: Brain,
  apply_patch: FileDiff,
};

export function iconFor(kind: string): LucideIcon {
  return ICONS[kind] ?? Wrench;
}
