import type { Chip, ChipTone } from "@/lib/chips";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const TONES: Record<ChipTone, string> = {
  default: "border-border text-foreground/90",
  cost: "border-primary/40 bg-primary/10 text-primary font-semibold",
  ok: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  warn: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  muted: "border-border text-muted-foreground",
};

export function ChipView({ chip }: { chip: Chip }) {
  const node = (
    <span
      className={cn("inline-flex h-6 items-center rounded-full border px-2.5 font-mono text-[11px] whitespace-nowrap", TONES[chip.tone])}
    >
      {chip.text}
    </span>
  );
  if (!chip.title) return node;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{node}</TooltipTrigger>
      <TooltipContent>{chip.title}</TooltipContent>
    </Tooltip>
  );
}

export function ChipRow({ chips, className }: { chips: Chip[]; className?: string }) {
  if (!chips.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {chips.map((c, i) => (
        <ChipView key={`${c.text}-${i}`} chip={c} />
      ))}
    </div>
  );
}
