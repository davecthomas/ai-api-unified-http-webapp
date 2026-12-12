// What is open: the capability, the endpoint's name, its route, and one line
// on what it does; with search, the color scheme, and the connection. On a
// phone the route gives its room to the title, and search is an icon.

import { Moon, Search, Sun } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MethodBadge } from "./MethodBadge";
import { CopyButton } from "./CopyButton";
import { GROUPS } from "@/endpoints/registry";
import { route, summary, title } from "@/endpoints/meta";
import { useUi } from "@/stores/ui";
import { connection } from "@/stores/connection";
import type { EndpointSpec } from "@/endpoints/types";

export function Topbar({ endpoint }: { endpoint: EndpointSpec }) {
  const { method, path } = route(endpoint);
  const group = GROUPS.find((g) => g.id === endpoint.group);
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const setCommandOpen = useUi((s) => s.setCommandOpen);
  const isRoute = method !== "FLOW" && method !== "VIEW";

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b px-4 max-sm:gap-2 max-sm:px-3">
      <SidebarTrigger className="-ml-1 pointer-coarse:size-10" />
      <Separator orientation="vertical" className="h-8 max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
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
      <Button
        variant="outline"
        size="sm"
        className="hidden w-56 justify-start text-muted-foreground md:flex"
        onClick={() => setCommandOpen(true)}
      >
        <Search />
        <span className="flex-1 text-left">Jump to…</span>
        <Kbd>⌘K</Kbd>
      </Button>
      <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Find an endpoint" onClick={() => setCommandOpen(true)}>
        <Search />
      </Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Toggle color scheme"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{theme === "dark" ? "Light" : "Dark"} mode</TooltipContent>
      </Tooltip>
    </header>
  );
}
