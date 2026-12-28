// Small sets drawn so every option is visible at once. A row of buttons suits
// short values, and described cards suit options that each need a line of their
// own.

import { Check } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Why } from "@/components/app/Why";
import { Badges } from "./Combobox";
import { cn } from "@/lib/utils";
import type { Choice } from "@/endpoints/types";

interface Props {
  id: string;
  value: string;
  onChange: (value: string, choice?: Choice) => void;
  choices: Choice[];
  /** Adds a first option meaning "send nothing", named this. */
  noneLabel?: string;
  disabled?: boolean;
}

export function Segmented({ id, value, onChange, choices, noneLabel, disabled }: Props) {
  const all: Choice[] = noneLabel ? [{ value: "", label: noneLabel }, ...choices] : choices;
  return (
    <ToggleGroup
      id={id}
      type="single"
      variant="outline"
      value={value || "__none__"}
      onValueChange={(v) => {
        // Radix sends "" when the pressed item is pressed again; keep the pick.
        if (!v) return;
        const next = v === "__none__" ? "" : v;
        onChange(
          next,
          all.find((c) => c.value === next),
        );
      }}
      disabled={disabled}
      className="w-full flex-wrap"
    >
      {all.map((c) => (
        <Why key={c.value || "__none__"} reason={c.disabled} className="flex-auto">
          <ToggleGroupItem
            value={c.value || "__none__"}
            disabled={Boolean(c.disabled)}
            title={c.description}
            className={cn("h-9 flex-auto px-3 text-[13px]", !c.value && "text-muted-foreground")}
          >
            {c.label}
          </ToggleGroupItem>
        </Why>
      ))}
    </ToggleGroup>
  );
}

export function ChoiceCards({ id, value, onChange, choices, noneLabel, disabled }: Props) {
  // Name what "Default" means when the catalogue marks a default choice.
  const fallback = choices.find((c) => c.badges?.includes("default"));
  const all: Choice[] = noneLabel
    ? [
        {
          value: "",
          label: noneLabel,
          description: fallback ? `Not sent: the deployment's default, ${fallback.label}` : "Not sent: the deployment decides",
        },
        ...choices,
      ]
    : choices;
  return (
    <div id={id} role="radiogroup" className="grid grid-cols-1 gap-2 @md:grid-cols-2 @3xl:grid-cols-3">
      {all.map((c) => {
        const on = c.value === value;
        return (
          <Why key={c.value || "__none__"} reason={c.disabled}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled || Boolean(c.disabled)}
              onClick={() => onChange(c.value, c)}
              className={cn(
                "relative flex h-full w-full min-w-0 flex-col items-start gap-1 rounded-lg border border-input bg-card/40 p-3 text-left transition-colors outline-none",
                "hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
                on && "border-primary bg-primary/5 ring-1 ring-primary/40",
              )}
            >
              <span className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 pr-5">
                <span className={cn("text-sm font-medium", !c.value && "text-muted-foreground")}>{c.label}</span>
                {c.code && <code className="text-[11px] text-muted-foreground">{c.code}</code>}
                <Badges badges={c.badges} />
              </span>
              {c.description && <span className="text-xs leading-snug text-muted-foreground">{c.description}</span>}
              {on && <Check className="absolute top-3 right-3 size-4 text-primary" />}
            </button>
          </Why>
        );
      })}
    </div>
  );
}

/** Several values from a known set, held as one per line. */
export function MultiChoice({
  id,
  value,
  onChange,
  choices,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  choices: Choice[];
}) {
  const picked = new Set(
    value
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const extra = [...picked].filter((v) => !choices.some((c) => c.value === v));
  const toggle = (v: string) => {
    const next = new Set(picked);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    onChange([...choices.map((c) => c.value), ...extra].filter((x) => next.has(x)).join("\n"));
  };
  return (
    <div id={id} className="flex flex-wrap gap-2">
      {[...choices, ...extra.map((v) => ({ value: v, label: v }) as Choice)].map((c) => {
        const on = picked.has(c.value);
        return (
          <button
            key={c.value}
            type="button"
            role="checkbox"
            aria-checked={on}
            title={c.description}
            onClick={() => toggle(c.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border border-input px-3 py-1 text-[13px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              on ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:border-primary/40 hover:text-foreground",
            )}
          >
            <Check className={cn("size-3.5", on ? "opacity-100" : "opacity-30")} />
            {c.label}
          </button>
        );
      })}
    </div>
  );
}
