// The left navigation, as in the sample console. At the top, the provider every
// screen calls. In the middle, every endpoint, grouped by capability and
// searchable. At the bottom, who calls are made for.

import { useMemo, useRef, useState, useEffect } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Button } from "@/components/ui/button";
import { BrandMark } from "./Brand";
import { GatewayStatus } from "./GatewayStatus";
import { ActingAs } from "./ActingAs";
import { ProviderSwitch } from "./ProviderSwitch";
import { servedBy } from "./provider-targets";
import { providerById } from "@/lib/providers";
import { MethodBadge } from "./MethodBadge";
import { ENDPOINTS, GROUPS } from "@/endpoints/registry";
import { GROUP_ICONS } from "@/endpoints/groups";
import { route, summary, title } from "@/endpoints/meta";
import { useUi } from "@/stores/ui";
import { APP_VERSION } from "@/config/version";
import { APP_NAME } from "@/config/app";

export function AppSidebar() {
  const active = useUi((s) => s.active);
  const open = useUi((s) => s.open);
  const navGroups = useUi((s) => s.navGroups);
  const setNavGroup = useUi((s) => s.setNavGroup);
  const provider = providerById(useUi((s) => s.provider));
  // With a provider chosen, the screens it has no engine for keep their own.
  const served = useMemo(() => (provider ? servedBy(provider.id) : undefined), [provider]);
  const { isMobile, setOpenMobile } = useSidebar();
  const [filter, setFilter] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" focuses the search, as in most consoles.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea, [contenteditable]");
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const matches = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return ENDPOINTS;
    return ENDPOINTS.filter((e) => `${title(e)} ${e.label} ${summary(e)}`.toLowerCase().includes(q));
  }, [filter]);

  const searching = filter.trim() !== "";
  const activeGroup = ENDPOINTS.find((e) => e.id === active)?.group;

  // Going to an endpoint (from the palette, a link, a hash) shows its section,
  // even one the user had closed.
  useEffect(() => {
    if (activeGroup && useUi.getState().navGroups[activeGroup] === false) setNavGroup(activeGroup, true);
  }, [activeGroup, setNavGroup]);

  return (
    // On a desktop the sidebar sits between the app's header and status bar,
    // which show the app's name and the gateway. On a phone it is a drawer over
    // the whole page, so it shows both itself, plus a close button.
    <Sidebar collapsible="offcanvas" className="top-(--header-height)! bottom-(--footer-height)! h-auto!">
      <SidebarHeader className="gap-3 p-3">
        {isMobile && (
          <>
            <div className="flex items-center gap-2.5 pl-1">
              <BrandMark className="size-7" />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-sm font-semibold tracking-tight">{APP_NAME}</p>
                <p className="text-[11px] text-muted-foreground">v{APP_VERSION}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Close the endpoint list" onClick={() => setOpenMobile(false)}>
                <X className="size-5" />
              </Button>
            </div>
            <GatewayStatus />
          </>
        )}
        <ProviderSwitch />
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches[0]) {
                open(matches[0].id);
                setFilter("");
                searchRef.current?.blur();
              }
              if (e.key === "Escape") setFilter("");
            }}
            placeholder="Search endpoints"
            className="h-8 bg-background/60 pr-8 pl-8 text-[13px]"
          />
          <Kbd className="absolute top-1/2 right-2 -translate-y-1/2 pointer-coarse:hidden">/</Kbd>
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0">
        {GROUPS.map((group) => {
          const items = matches.filter((e) => e.group === group.id);
          if (!items.length) return null;
          const Icon = GROUP_ICONS[group.id];
          // Closed until opened, so every section fits above the fold. A
          // section holding the open endpoint shows unless the user closed it,
          // and a search opens every section with a match.
          const isOpen = searching || (navGroups[group.id] ?? group.id === activeGroup);
          const holdsActive = group.id === activeGroup;
          return (
            <Collapsible
              key={group.id}
              open={isOpen}
              onOpenChange={(next) => !searching && setNavGroup(group.id, next)}
              className="group/collapsible"
            >
              <SidebarGroup className="py-0.5">
                <SidebarGroupLabel
                  asChild
                  className="h-8 cursor-pointer gap-1.5 text-[11px] tracking-wide uppercase hover:bg-sidebar-accent hover:text-sidebar-accent-foreground pointer-coarse:h-10"
                >
                  <CollapsibleTrigger className="w-full">
                    {Icon && <Icon className="size-3.5" />}
                    <span className="flex-1 text-left">{group.label}</span>
                    {!isOpen && holdsActive && <span className="size-1.5 rounded-full bg-primary" aria-label="holds the open endpoint" />}
                    <span className="font-mono text-[10px] text-muted-foreground tabular-nums normal-case">{items.length}</span>
                    <ChevronRight className="size-3.5 text-muted-foreground transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                  </CollapsibleTrigger>
                </SidebarGroupLabel>
                <CollapsibleContent>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {items.map((endpoint) => {
                        const unserved = served?.get(endpoint.id) === false;
                        return (
                          <SidebarMenuItem key={endpoint.id}>
                            <SidebarMenuButton
                              isActive={endpoint.id === active}
                              onClick={() => {
                                open(endpoint.id);
                                if (isMobile) setOpenMobile(false);
                              }}
                              tooltip={endpoint.label}
                              title={unserved ? `${provider?.label} has no engine here; this screen keeps its own` : undefined}
                              data-unserved={unserved || undefined}
                              className="h-7.5 gap-2 text-[13px] data-[active=true]:font-medium data-unserved:text-muted-foreground/70 pointer-coarse:h-10 pointer-coarse:text-sm"
                            >
                              <span className="flex-1 truncate">{title(endpoint)}</span>
                              {unserved && (
                                <span className="text-[10px] text-muted-foreground/80" aria-label={`not ${provider?.label}`}>
                                  own
                                </span>
                              )}
                              <MethodBadge method={route(endpoint).method} className="opacity-80" />
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          );
        })}
        {!matches.length && <p className="px-4 py-6 text-center text-xs text-muted-foreground">No endpoint matches "{filter}".</p>}
      </SidebarContent>

      <SidebarFooter className="p-3">
        <ActingAs />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
