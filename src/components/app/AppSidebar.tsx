// The left navigation, as in the sample console: every endpoint grouped by
// capability, searchable, with who calls are made for at the bottom.

import { useMemo, useRef, useState, useEffect } from "react";
import { Hexagon, Search } from "lucide-react";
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
import { GatewayStatus } from "./GatewayStatus";
import { ActingAs } from "./ActingAs";
import { MethodBadge } from "./MethodBadge";
import { ENDPOINTS, GROUPS } from "@/endpoints/registry";
import { GROUP_ICONS } from "@/endpoints/groups";
import { route, summary, title } from "@/endpoints/meta";
import { useUi } from "@/stores/ui";
import { APP_VERSION } from "@/config/version";

export function AppSidebar() {
  const active = useUi((s) => s.active);
  const open = useUi((s) => s.open);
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

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="gap-3 p-3">
        <div className="flex items-center gap-2.5 px-1 pt-1">
          <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Hexagon className="size-4" strokeWidth={2.5} />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight">ai-api-unified</div>
            <div className="text-[11px] text-muted-foreground">Gateway console · v{APP_VERSION}</div>
          </div>
        </div>
        <GatewayStatus />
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
          return (
            <SidebarGroup key={group.id} className="py-1">
              <SidebarGroupLabel className="gap-1.5 text-[11px] tracking-wide uppercase">
                {Icon && <Icon className="size-3.5" />}
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map((endpoint) => (
                    <SidebarMenuItem key={endpoint.id}>
                      <SidebarMenuButton
                        isActive={endpoint.id === active}
                        onClick={() => {
                          open(endpoint.id);
                          if (isMobile) setOpenMobile(false);
                        }}
                        tooltip={endpoint.label}
                        className="h-7.5 gap-2 text-[13px] data-[active=true]:font-medium pointer-coarse:h-10 pointer-coarse:text-sm"
                      >
                        <span className="flex-1 truncate">{title(endpoint)}</span>
                        <MethodBadge method={route(endpoint).method} className="opacity-80" />
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
        {!matches.length && <p className="px-4 py-6 text-center text-xs text-muted-foreground">No endpoint matches “{filter}”.</p>}
      </SidebarContent>

      <SidebarFooter className="p-3">
        <ActingAs />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
