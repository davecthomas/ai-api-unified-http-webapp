import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A titled block inside a pane: the unit screens compose. */
export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            {title && <h3 className="text-sm font-semibold">{title}</h3>}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Muted explanatory text under a control or a result. */
export function Note({ children, tone = "muted", className }: { children: ReactNode; tone?: "muted" | "warn"; className?: string }) {
  return (
    <p
      className={cn("text-xs leading-relaxed", tone === "warn" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground", className)}
    >
      {children}
    </p>
  );
}
