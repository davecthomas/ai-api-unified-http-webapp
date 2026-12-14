// A card that turns one tool on or off: its icon, its name in words with the
// API name beside it, what it does, and a footnote. The built-in tools and
// your own functions draw the same card, so every tool reads alike.

import type { ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function CheckCard({
  icon: Icon,
  title,
  code,
  badge,
  description,
  footnote,
  on,
  onToggle,
}: {
  icon: LucideIcon;
  title: string;
  code: string;
  badge?: ReactNode;
  description: ReactNode;
  footnote?: ReactNode;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={title}
      onClick={onToggle}
      className={cn(
        "group flex h-full w-full items-start gap-2.5 rounded-lg border border-input bg-card/40 p-2.5 text-left transition-colors outline-none hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        on && "border-primary/70 bg-primary/5",
      )}
    >
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground transition-colors",
          on && "bg-primary text-primary-foreground",
        )}
      >
        {on ? <Check className="size-4" /> : <Icon className="size-4" />}
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex items-center gap-1.5">
          <span className="text-[13px] font-medium">{title}</span>
          {badge}
          <code className="ml-auto truncate text-[10px] text-muted-foreground">{code}</code>
        </span>
        <span className="block text-[11.5px] leading-snug text-muted-foreground">{description}</span>
        {footnote && <span className="block text-[10.5px] text-muted-foreground/80">{footnote}</span>}
      </span>
    </button>
  );
}
