// The gateway's versions and Redis at a glance; a click opens Connection.
// A pill in the header, and a fuller card in the phone drawer.

import { ChevronRight } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useGateway } from "@/lib/gateway";
import { useUi } from "@/stores/ui";
import { TARGET_GATEWAY } from "@/config/version";
import { cn } from "@/lib/utils";

/** The status light's color: checking, not answering, older than targeted, or fine. */
export function useGatewayTone() {
  const q = useGateway();
  const tone = q.isLoading
    ? "bg-muted-foreground animate-pulse"
    : q.isError
      ? "bg-rose-500"
      : q.data?.older
        ? "bg-amber-500"
        : "bg-emerald-500";
  return { ...q, tone };
}

export function redisLabel(redis: string | null | undefined) {
  return redis === "ok" ? "redis ok" : redis === "not_configured" ? "no redis" : `redis ${redis ?? "?"}`;
}

export function GatewayPill() {
  const { data, isLoading, isError, tone } = useGatewayTone();
  const open = useUi((s) => s.setConnectionOpen);
  const label = isLoading ? "Checking…" : isError ? "Not answering" : `gateway ${data?.health.service_version}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => open(true)}
          aria-label={`Connection: ${label}`}
          className="flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs transition-colors outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:h-10"
        >
          <span className={cn("size-2 shrink-0 rounded-full", tone)} />
          <span className={cn("font-mono max-sm:hidden", isError && "text-rose-600 dark:text-rose-400")}>{label}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {data
          ? `Library ${data.health.library_version} · API ${data.health.api_version} · ${redisLabel(data.redis)}${data.older ? ` · this console targets ${TARGET_GATEWAY}` : ""}. Click for the connection.`
          : "Set the gateway's URL and key"}
      </TooltipContent>
    </Tooltip>
  );
}

export function GatewayStatus() {
  const { data, isLoading, isError, tone } = useGatewayTone();
  const open = useUi((s) => s.setConnectionOpen);
  return (
    <button
      type="button"
      onClick={() => open(true)}
      className="group flex w-full items-center gap-2.5 rounded-lg border bg-background/60 px-2.5 py-2 text-left transition-colors hover:bg-sidebar-accent"
    >
      <span className="relative flex size-2 shrink-0">
        {!isLoading && !isError && <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-40", tone)} />}
        <span className={cn("relative inline-flex size-2 rounded-full", tone)} />
      </span>
      <span className="min-w-0 flex-1">
        {isLoading && <span className="block text-xs text-muted-foreground">Checking the gateway…</span>}
        {isError && (
          <>
            <span className="block text-xs font-medium text-rose-600 dark:text-rose-400">Gateway not answering</span>
            <span className="block text-[11px] text-muted-foreground">Set up the connection</span>
          </>
        )}
        {data && (
          <>
            <span className="block truncate font-mono text-[11.5px] font-medium">gateway {data.health.service_version}</span>
            <span className="block truncate font-mono text-[10.5px] text-muted-foreground">
              lib {data.health.library_version} · {redisLabel(data.redis)}
              {data.older && ` · targets ${TARGET_GATEWAY}`}
            </span>
          </>
        )}
      </span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
