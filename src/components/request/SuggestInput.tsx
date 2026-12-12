// A text input that offers suggestions as you type, and still takes any
// value: a model id the catalog does not list yet is still callable.

import { useEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Suggestion } from "@/endpoints/types";

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: Suggestion[];
  placeholder?: string;
  loading?: boolean;
}

export function SuggestInput({ id, value, onChange, suggestions, placeholder, loading }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [typed, setTyped] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Until the user types, show everything: the field usually opens holding a
  // default that would otherwise filter the list down to itself.
  const shown = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!typed || !q) return suggestions.slice(0, 200);
    return suggestions.filter((s) => s.value.toLowerCase().includes(q) || s.label?.toLowerCase().includes(q)).slice(0, 200);
  }, [suggestions, value, typed]);

  useEffect(() => setActive(0), [shown.length]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = (s: Suggestion) => {
    onChange(s.value);
    setOpen(false);
    setTyped(false);
  };

  return (
    <Popover open={open && (shown.length > 0 || Boolean(loading))} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          id={id}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className="font-mono text-[13px]"
          role="combobox"
          aria-expanded={open}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={(e) => {
            onChange(e.target.value);
            setTyped(true);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) setOpen(true);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, shown.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter" && open && shown[active] && !(e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              choose(shown[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-(--radix-popover-trigger-width) min-w-72 p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div ref={listRef} className="max-h-72 overflow-y-auto">
          {loading && !shown.length && <p className="px-2 py-1.5 text-xs text-muted-foreground">Loading suggestions…</p>}
          {shown.map((s, i) => (
            <button
              key={s.value}
              type="button"
              data-index={i}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(s)}
              className={cn(
                "flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left",
                i === active ? "bg-accent text-accent-foreground" : "hover:bg-accent/60",
              )}
            >
              <span className="font-mono text-[12.5px]">{s.value}</span>
              {s.label && <span className="text-[11px] text-muted-foreground">{s.label}</span>}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
