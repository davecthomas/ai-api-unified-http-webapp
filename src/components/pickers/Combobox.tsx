// A searchable list of described choices behind a button that shows the
// current pick by name. It still takes a value it does not list, where the
// field allows: a model the price list has not caught up with is callable.

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, CornerDownLeft, Loader2, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Choice } from "@/endpoints/types";

export function Badges({ badges, className }: { badges?: readonly string[]; className?: string }) {
  if (!badges?.length) return null;
  return (
    <span className={cn("flex shrink-0 flex-wrap gap-1", className)}>
      {badges.map((b) => (
        <Badge key={b} variant={b === "default" ? "secondary" : "outline"} className="h-4.5 px-1.5 text-[10px] font-normal">
          {b}
        </Badge>
      ))}
    </span>
  );
}

interface Props {
  id: string;
  value: string;
  onChange: (value: string, choice?: Choice) => void;
  choices: Choice[];
  loading?: boolean;
  /** What an empty value means: "engine default", "the deployment's model". */
  placeholder?: string;
  /** Takes a typed value the list does not hold. */
  custom?: boolean;
  /** Offers a way back to empty (send nothing). */
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Combobox({
  id,
  value,
  onChange,
  choices,
  loading,
  placeholder = "Choose…",
  custom = true,
  clearable,
  disabled,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const picked = choices.find((c) => c.value === value);

  const groups = useMemo(() => {
    const map = new Map<string, Choice[]>();
    for (const c of choices) {
      const g = c.group ?? "";
      map.set(g, [...(map.get(g) ?? []), c]);
    }
    return [...map];
  }, [choices]);

  const typed = search.trim();
  const offerTyped = custom && typed && !choices.some((c) => c.value === typed);

  const pick = (next: string, choice?: Choice) => {
    onChange(next, choice);
    setOpen(false);
    setSearch("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "flex min-h-9 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 py-1.5 text-left text-sm shadow-xs transition-colors outline-none",
            "hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
            className,
          )}
        >
          <span className="min-w-0 flex-1">
            {value ? (
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="max-w-[80%] shrink-0 truncate font-medium">{picked?.label ?? value}</span>
                {picked?.description && <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{picked.description}</span>}
              </span>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </span>
          {loading ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
          ) : (
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-80 p-0" align="start">
        <Command
          filter={(itemValue, query, keywords) => {
            const q = query.toLowerCase();
            return [itemValue, ...(keywords ?? [])].some((k) => k.toLowerCase().includes(q)) ? 1 : 0;
          }}
        >
          <CommandInput
            placeholder={custom ? "Search, or type a value…" : "Search…"}
            value={search}
            onValueChange={setSearch}
            onKeyDown={(e) => {
              // Enter on a value nothing matches takes it as typed.
              if (e.key === "Enter" && offerTyped && !choices.some((c) => c.label.toLowerCase().includes(typed.toLowerCase()))) {
                e.preventDefault();
                pick(typed);
              }
            }}
          />
          <CommandList className="max-h-80">
            <CommandEmpty>{loading ? "Loading…" : custom ? "No match. Press Enter to use what you typed." : "No match."}</CommandEmpty>
            {offerTyped && (
              <CommandGroup>
                <CommandItem value={`use:${typed}`} keywords={[typed]} onSelect={() => pick(typed)}>
                  <CornerDownLeft className="text-muted-foreground" />
                  Use <span className="font-mono">“{typed}”</span>
                </CommandItem>
              </CommandGroup>
            )}
            {clearable && value && (
              <CommandGroup>
                <CommandItem value="__clear__" keywords={[placeholder]} onSelect={() => pick("")}>
                  <X className="text-muted-foreground" />
                  <span className="text-muted-foreground">Clear: {placeholder}</span>
                </CommandItem>
              </CommandGroup>
            )}
            {groups.map(([group, items], i) => (
              <div key={group || i}>
                {i > 0 && <CommandSeparator />}
                <CommandGroup heading={group || undefined}>
                  {items.map((c) => (
                    <CommandItem
                      key={c.value}
                      value={c.value}
                      keywords={[c.label, c.description ?? "", ...(c.badges ?? [])]}
                      disabled={Boolean(c.disabled)}
                      onSelect={() => pick(c.value, c)}
                      className="items-start gap-2 py-2"
                    >
                      <Check className={cn("mt-0.5 size-4 shrink-0", c.value === value ? "opacity-100" : "opacity-0")} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium">{c.label}</span>
                          <Badges badges={c.badges} />
                        </span>
                        {(c.disabled || c.description) && (
                          <span className="block text-xs text-muted-foreground">{c.disabled || c.description}</span>
                        )}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </div>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
