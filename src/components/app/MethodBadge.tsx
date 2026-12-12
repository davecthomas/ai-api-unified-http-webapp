import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  GET: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 ring-emerald-500/25",
  POST: "text-sky-600 dark:text-sky-400 bg-sky-500/10 ring-sky-500/25",
  PUT: "text-amber-600 dark:text-amber-400 bg-amber-500/10 ring-amber-500/25",
  DELETE: "text-rose-600 dark:text-rose-400 bg-rose-500/10 ring-rose-500/25",
  WS: "text-violet-600 dark:text-violet-400 bg-violet-500/10 ring-violet-500/25",
};

/** An HTTP method as a small colored tag; FLOW and VIEW mark multi-call screens. */
export function MethodBadge({ method, className }: { method: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[18px] min-w-9 shrink-0 items-center justify-center rounded px-1 font-mono text-[10px] font-semibold tracking-wide ring-1 ring-inset",
        TONES[method] ?? "text-muted-foreground bg-muted ring-border",
        className,
      )}
    >
      {method === "DELETE" ? "DEL" : method}
    </span>
  );
}
