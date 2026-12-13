// The status bar along the bottom. It shows this app's version, then the
// gateway's, the library's and the API's as the gateway reports them. It also
// shows Redis, the URL calls go to, and the related repositories.

import { Fragment, type ReactNode } from "react";
import { GitHubMark } from "./Brand";
import { redisLabel, useGatewayTone } from "./GatewayStatus";
import { APP_NAME, LINKS } from "@/config/app";
import { APP_VERSION, TARGET_GATEWAY } from "@/config/version";
import { useConnection } from "@/stores/connection";
import { useUi } from "@/stores/ui";
import { cn } from "@/lib/utils";

function Sep({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("text-border", className)}>
      ·
    </span>
  );
}

function hostOf(base: string) {
  try {
    return new URL(base).host;
  } catch {
    return base;
  }
}

export function StatusFooter() {
  const { data, isLoading, isError, tone } = useGatewayTone();
  const base = useConnection((s) => s.baseUrl);
  const openConnection = useUi((s) => s.setConnectionOpen);

  const items: { key: string; node: ReactNode; className?: string }[] = [
    {
      key: "app",
      node: (
        <span>
          <span className="max-md:hidden">{APP_NAME} </span>
          <span className="font-mono text-foreground/80">v{APP_VERSION}</span>
        </span>
      ),
    },
    {
      key: "gateway",
      node: (
        <button
          type="button"
          onClick={() => openConnection(true)}
          className="inline-flex items-center gap-1.5 font-mono hover:text-foreground"
          title="Open the connection settings"
        >
          <span className={cn("size-1.5 rounded-full", tone)} aria-hidden />
          {isLoading ? "gateway …" : isError ? "gateway not answering" : `gateway ${data?.health.service_version}`}
        </button>
      ),
    },
    ...(data
      ? [
          { key: "lib", node: <span className="font-mono">library {data.health.library_version}</span> },
          { key: "api", node: <span className="font-mono">API {data.health.api_version}</span>, className: "max-md:hidden" },
          { key: "redis", node: <span>{redisLabel(data.redis)}</span>, className: "max-sm:hidden" },
        ]
      : []),
    {
      key: "target",
      node: (
        <span className={cn(data?.older && "text-amber-600 dark:text-amber-400")}>
          checked against gateway <span className="font-mono">{TARGET_GATEWAY}</span>
        </span>
      ),
      className: data?.older ? "" : "max-lg:hidden",
    },
  ];

  return (
    <footer className="flex h-(--footer-height) shrink-0 items-center gap-2 overflow-hidden border-t bg-sidebar px-3 text-[11px] whitespace-nowrap text-muted-foreground md:px-4">
      <div className="flex min-w-0 items-center gap-2 overflow-hidden">
        {items.map((item, i) => (
          <Fragment key={item.key}>
            {i > 0 && <Sep className={item.className} />}
            <span className={cn("shrink-0", item.className)}>{item.node}</span>
          </Fragment>
        ))}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-3 max-sm:hidden">
        <span className="font-mono max-xl:hidden" title="Where calls go">
          {hostOf(base)}
        </span>
        <a className="hover:text-foreground max-lg:hidden" href={LINKS.gateway} target="_blank" rel="noreferrer">
          Gateway
        </a>
        <a className="hover:text-foreground max-lg:hidden" href={LINKS.library} target="_blank" rel="noreferrer">
          Library
        </a>
        <a className="hover:text-foreground max-lg:hidden" href={LINKS.sample} target="_blank" rel="noreferrer">
          Sample app
        </a>
        <a className="inline-flex items-center gap-1 hover:text-foreground" href={LINKS.source} target="_blank" rel="noreferrer">
          <GitHubMark className="size-3" />
          Source
        </a>
      </div>
    </footer>
  );
}
