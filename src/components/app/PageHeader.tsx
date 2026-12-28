// The open endpoint's header, above its request and response: the
// capability, the endpoint's name, its route, and one line on what it does.
// On a phone the route and the summary give their room to the name.

import { MethodBadge } from "./MethodBadge";
import { CopyButton } from "./CopyButton";
import { GROUPS } from "@/endpoints/registry";
import { route, summary, title } from "@/endpoints/meta";
import { connection } from "@/stores/connection";
import { readValues, useForms } from "@/stores/forms";
import type { EndpointSpec } from "@/endpoints/types";

export function PageHeader({ endpoint }: { endpoint: EndpointSpec }) {
  const declared = route(endpoint);
  const { method } = declared;
  const path = useForms(() => (endpoint.movesRoute && endpoint.path ? endpoint.path(readValues(endpoint)) : declared.path));
  const group = GROUPS.find((g) => g.id === endpoint.group);
  const isRoute = method !== "FLOW" && method !== "VIEW";

  return (
    <div className="flex h-14 shrink-0 items-center gap-3 border-b px-4 max-sm:h-12 max-sm:px-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs text-muted-foreground max-sm:hidden">
          <span className="shrink-0 whitespace-nowrap">{group?.label}</span>
          <span aria-hidden>/</span>
          <span className="truncate">{summary(endpoint)}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="truncate text-base font-semibold tracking-tight">{title(endpoint)}</h1>
          <MethodBadge method={method} />
          {isRoute && (
            <div className="group flex min-w-0 items-center max-sm:hidden">
              <code className="truncate text-xs text-muted-foreground">{path}</code>
              <span className="opacity-0 transition-opacity group-hover:opacity-100">
                <CopyButton text={connection.base() + path.replace(/\{[^}]+\}/g, "…")} label="Copy URL" />
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
