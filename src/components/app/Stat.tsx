import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatTone = "default" | "ok" | "cost" | "warn" | "muted";

/** One headline figure: a label, a value, and an optional line under it. */
export function Stat({
  label,
  value,
  detail,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: StatTone;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-lg border bg-card/60 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase [&_svg]:size-3.5">
        {icon}
        {label}
      </div>
      <div
        className={cn(
          "mt-0.5 font-mono text-lg font-semibold tracking-tight tabular",
          tone === "ok" && "text-emerald-600 dark:text-emerald-400",
          tone === "cost" && "text-primary",
          tone === "warn" && "text-amber-600 dark:text-amber-400",
          tone === "muted" && "text-muted-foreground",
        )}
      >
        {value}
      </div>
      {detail && <div className="truncate text-[11px] text-muted-foreground">{detail}</div>}
    </div>
  );
}

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-2 @lg:grid-cols-4", className)}>{children}</div>;
}
