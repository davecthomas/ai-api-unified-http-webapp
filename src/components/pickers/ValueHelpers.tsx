// Helpers around a value a person could type but should not have to. They are a
// slider for a bounded number, one-click values beside an input, and
// ready-made texts above a long field.

import { RotateCcw, Sparkles } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Option, Template } from "@/endpoints/types";

export function optionPairs(options: readonly Option[] = []): [string, string][] {
  return options.map((o) => (Array.isArray(o) ? [o[0], o[1]] : [o as string, (o as string) || "(default)"]));
}

interface RangeProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  range: { min: number; max: number; step: number; unit?: string };
  /** Empty means "not sent"; the slider rests here while it is. */
  rest?: number;
  optional?: boolean;
  disabled?: boolean;
}

export function RangeField({ id, value, onChange, range, rest, optional, disabled }: RangeProps) {
  const empty = value === "";
  const number = empty ? (rest ?? range.min) : Number(value);
  const decimals = String(range.step).split(".")[1]?.length ?? 0;
  return (
    <div className={cn("flex items-center gap-3", disabled && "opacity-50")}>
      <Slider
        id={id}
        min={range.min}
        max={range.max}
        step={range.step}
        value={[number]}
        disabled={disabled}
        onValueChange={([v]) => onChange(Number(v).toFixed(decimals))}
        className={cn("flex-1", empty && "opacity-50")}
      />
      <div className="relative w-24 shrink-0">
        <Input
          type="number"
          aria-label="value"
          min={range.min}
          max={range.max}
          step={range.step}
          value={value}
          placeholder={empty && optional ? "default" : undefined}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={cn("h-8 pr-7 text-right font-mono text-[13px]", range.unit && "pr-8")}
        />
        {range.unit && (
          <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground">{range.unit}</span>
        )}
      </div>
      {optional && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled || empty}
          aria-label="Back to the default (not sent)"
          title="Back to the default (not sent)"
          onClick={() => onChange("")}
        >
          <RotateCcw />
        </Button>
      )}
    </div>
  );
}

export function QuickValues({ options, value, onPick }: { options: readonly Option[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {optionPairs(options).map(([v, label]) => (
        <button
          key={v || "__none__"}
          type="button"
          onClick={() => onPick(v)}
          className={cn(
            "rounded-full border border-input px-2.5 py-0.5 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:px-3 pointer-coarse:py-1.5 pointer-coarse:text-sm",
            v === value
              ? "border-primary bg-primary/10 text-foreground"
              : "text-muted-foreground hover:border-primary/40 hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function TemplateChips({
  templates,
  value,
  onPick,
}: {
  templates: readonly Template[];
  value: string;
  onPick: (v: string, template: Template) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Sparkles className="size-3" />
        Start from
      </span>
      {templates.map((t) => {
        const chip = (
          <button
            type="button"
            onClick={() => onPick(t.value, t)}
            className={cn(
              "rounded-full border border-input px-2.5 py-0.5 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:px-3 pointer-coarse:py-1.5 pointer-coarse:text-sm",
              t.value === value
                ? "border-primary bg-primary/10 text-foreground"
                : "text-muted-foreground hover:border-primary/40 hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        );
        return t.description ? (
          <Tooltip key={t.label}>
            <TooltipTrigger asChild>{chip}</TooltipTrigger>
            <TooltipContent className="max-w-72">{t.description}</TooltipContent>
          </Tooltip>
        ) : (
          <span key={t.label}>{chip}</span>
        );
      })}
    </div>
  );
}
