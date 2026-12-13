// The provider every screen calls, chosen once at the top of the sidebar.
// Picking one moves the engine on every screen it can serve; a screen it
// has no engine for keeps its own, and the sidebar marks it.

import { useMemo } from "react";
import { Building2, ChevronsUpDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PROVIDERS, providerById } from "@/lib/providers";
import { useUi } from "@/stores/ui";
import { applyProvider, servedBy } from "./provider-targets";

function servedCount(id: string): number {
  return [...servedBy(id).values()].filter(Boolean).length;
}

export function ProviderSwitch() {
  const provider = useUi((s) => s.provider);
  const current = providerById(provider);
  const total = useMemo(() => servedBy("").size, []);
  const counts = useMemo(() => new Map(PROVIDERS.map((p) => [p.id, servedCount(p.id)])), []);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Provider: ${current?.label ?? "each screen chooses"}. Change it`}
          className="flex w-full items-center gap-2.5 rounded-lg border border-input bg-background/60 px-2.5 py-1.5 text-left transition-colors outline-none hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:border-primary/60 pointer-coarse:py-2.5"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <Building2 className="size-4" />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[10.5px] tracking-wide text-muted-foreground uppercase">Provider</span>
            <span className="block truncate text-[13px] font-medium">{current?.label ?? "Each screen chooses"}</span>
          </span>
          {current && (
            <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
              {counts.get(current.id)}/{total}
            </span>
          )}
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-80">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Sets the engine on every screen the provider serves
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={provider} onValueChange={applyProvider}>
          <DropdownMenuRadioItem value="" className="items-start py-1.5">
            <span className="min-w-0">
              <span className="block font-medium">Each screen chooses</span>
              <span className="block text-xs text-muted-foreground">Every screen goes back to its own engine</span>
            </span>
          </DropdownMenuRadioItem>
          <DropdownMenuSeparator />
          {PROVIDERS.map((p) => (
            <DropdownMenuRadioItem key={p.id} value={p.id} className="items-start py-1.5">
              <span className="min-w-0">
                <span className="flex items-baseline gap-2">
                  <span className="font-medium">{p.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                    {counts.get(p.id)} of {total} screens
                  </span>
                </span>
                <span className="block text-xs text-muted-foreground">{p.about}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
