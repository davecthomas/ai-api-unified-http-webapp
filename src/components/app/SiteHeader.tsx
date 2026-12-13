// The app's own header, across the full width. It shows what this is, the way
// to the endpoints, search, the gateway it is talking to, and the color scheme.
// The open endpoint has its own header below, in the workspace.

import { Moon, Search, Sun } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BrandMark, GitHubMark } from "./Brand";
import { GatewayPill } from "./GatewayStatus";
import { APP_NAME, APP_TAGLINE, LINKS } from "@/config/app";
import { useUi } from "@/stores/ui";

export function SiteHeader() {
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const setCommandOpen = useUi((s) => s.setCommandOpen);

  return (
    <header className="z-20 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background px-3 md:gap-3 md:px-4">
      <Tooltip>
        <TooltipTrigger asChild>
          <SidebarTrigger aria-label="Show or hide the endpoints" className="-ml-1 pointer-coarse:size-10" />
        </TooltipTrigger>
        <TooltipContent>Show or hide the endpoints</TooltipContent>
      </Tooltip>
      <Separator orientation="vertical" className="h-6 max-sm:hidden" />
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <BrandMark className="size-8 max-sm:size-7" />
        <div className="min-w-0 leading-tight">
          {/* The whole name on a phone, over two lines, rather than cut short. */}
          <p className="truncate text-[15px] font-semibold tracking-tight max-sm:line-clamp-2 max-sm:text-sm max-sm:whitespace-normal">
            {APP_NAME}
          </p>
          <p className="truncate text-xs text-muted-foreground max-md:hidden">{APP_TAGLINE}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="hidden w-48 justify-start text-muted-foreground xl:flex"
          onClick={() => setCommandOpen(true)}
        >
          <Search />
          <span className="flex-1 text-left">Jump to…</span>
          <Kbd>⌘K</Kbd>
        </Button>
        <Button variant="ghost" size="icon-sm" className="xl:hidden" aria-label="Find an endpoint" onClick={() => setCommandOpen(true)}>
          <Search />
        </Button>
        <GatewayPill />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="max-sm:hidden" asChild>
              <a href={LINKS.source} target="_blank" rel="noreferrer" aria-label="Source on GitHub">
                <GitHubMark />
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Source on GitHub</TooltipContent>
        </Tooltip>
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
      </div>
    </header>
  );
}
