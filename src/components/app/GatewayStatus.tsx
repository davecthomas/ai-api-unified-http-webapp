// The gateway's versions and Redis at a glance; a click opens Connection.

import { ChevronRight } from "lucide-react";
import { useGateway } from "@/lib/gateway";
import { useUi } from "@/stores/ui";
import { TARGET_GATEWAY } from "@/config/version";
import { cn } from "@/lib/utils";

export function GatewayStatus() {
  const { data, isLoading, isError } = useGateway();
  const open = useUi((s) => s.setConnectionOpen);
  const tone = isLoading ? "bg-muted-foreground animate-pulse" : isError ? "bg-rose-500" : data?.older ? "bg-amber-500" : "bg-emerald-500";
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
              lib {data.health.library_version} ·{" "}
              {data.redis === "ok" ? "redis ok" : data.redis === "not_configured" ? "no redis" : `redis ${data.redis ?? "?"}`}
              {data.older && ` · targets ${TARGET_GATEWAY}`}
            </span>
          </>
        )}
      </span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
