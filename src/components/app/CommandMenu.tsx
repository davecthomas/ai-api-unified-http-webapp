// ⌘K: jump to any endpoint by name, route, or what it does, and reach the
// console's settings without the mouse.

import { useEffect } from "react";
import { Eraser, Moon, PlugZap, UserRound } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { MethodBadge } from "./MethodBadge";
import { ENDPOINTS, GROUPS } from "@/endpoints/registry";
import { GROUP_ICONS } from "@/endpoints/groups";
import { route, summary, title } from "@/endpoints/meta";
import { useUi } from "@/stores/ui";
import { pane } from "@/stores/response";

// cmdk's default matcher is fuzzy: "video" scores "Count tokens" because the
// letters occur, scattered, in its summary. Every word typed must appear;
// a hit in the title outranks one in the route, which outranks the summary.
export function rank(value: string, search: string, keywords: string[] = []): number {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const [name = value, path = "", about = ""] = keywords.length ? keywords : [value];
  const fields = [name, path, about, value].map((f) => f.toLowerCase());
  let score = 0;
  for (const word of words) {
    const at = fields.findIndex((f) => f.includes(word));
    if (at < 0) return 0;
    const bonus = fields[0].startsWith(word) ? 0.1 : 0;
    score += [1, 0.7, 0.4, 0.3][at] + bonus;
  }
  return score / words.length;
}

export function CommandMenu() {
  const ui = useUi();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        useUi.getState().setCommandOpen(!useUi.getState().commandOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const act = (fn: () => void) => {
    ui.setCommandOpen(false);
    fn();
  };

  return (
    <CommandDialog
      open={ui.commandOpen}
      onOpenChange={ui.setCommandOpen}
      title="Jump to"
      description="Search endpoints and actions"
      // On a phone, at the top: centred, the keyboard would cover its results.
      className="max-sm:top-3 max-sm:translate-y-0"
    >
      {/* This CommandDialog is only the dialog; cmdk's root goes inside it. */}
      <Command filter={rank}>
        <CommandInput placeholder="Search endpoints, routes, and actions…" />
        <CommandList className="max-h-[420px] max-sm:max-h-[45svh]">
          <CommandEmpty>Nothing matches.</CommandEmpty>
          {GROUPS.map((group) => {
            const Icon = GROUP_ICONS[group.id];
            return (
              <CommandGroup key={group.id} heading={group.label}>
                {ENDPOINTS.filter((e) => e.group === group.id).map((e) => (
                  <CommandItem
                    key={e.id}
                    value={e.id}
                    keywords={[title(e), route(e).path, summary(e)]}
                    onSelect={() => ui.open(e.id)}
                    className="gap-2.5"
                  >
                    {Icon && <Icon className="text-muted-foreground" />}
                    <span className="truncate max-sm:shrink-0">{title(e)}</span>
                    <span className="truncate font-mono text-[11px] text-muted-foreground max-sm:hidden">{route(e).path}</span>
                    <MethodBadge method={route(e).method} className="ml-auto" />
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
          <CommandSeparator />
          <CommandGroup heading="Console">
            <CommandItem onSelect={() => act(() => ui.setConnectionOpen(true))}>
              <PlugZap /> Connection settings
            </CommandItem>
            <CommandItem onSelect={() => act(() => ui.setActingAsOpen(true))}>
              <UserRound /> Acting as: tags, headers, profile
            </CommandItem>
            <CommandItem onSelect={() => act(() => ui.setTheme(ui.theme === "dark" ? "light" : "dark"))}>
              <Moon /> Toggle dark mode
            </CommandItem>
            <CommandItem onSelect={() => act(() => pane.clear())}>
              <Eraser /> Clear the response
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
