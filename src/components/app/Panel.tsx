// A workspace section that folds away: a header with a chevron, the title,
// its API name, and a one-line summary of what is set, so a closed panel
// still says what it holds. Actions sit beside the header, outside the
// toggle. Whether it is open is remembered per panel.

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useUi } from "@/stores/ui";
import { cn } from "@/lib/utils";

export function Panel({
  id,
  title,
  code,
  summary,
  defaultOpen = false,
  actions,
  className,
  children,
}: {
  id: string;
  title: string;
  code?: string;
  summary?: ReactNode;
  defaultOpen?: boolean;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const open = useUi((s) => s.panels[id] ?? defaultOpen);
  const setPanel = useUi((s) => s.setPanel);
  return (
    <Collapsible open={open} onOpenChange={(next) => setPanel(id, next)} className="group/panel rounded-lg border">
      <div className="flex min-w-0 items-center gap-2 pr-2">
        <CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/panel:rotate-90" />
          <span className="shrink-0 font-medium whitespace-nowrap">{title}</span>
          {code && <code className="shrink-0 text-[11px] text-muted-foreground">{code}</code>}
          {summary && <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">{summary}</span>}
        </CollapsibleTrigger>
        {actions}
      </div>
      <CollapsibleContent className={cn("border-t p-3", className)}>{children}</CollapsibleContent>
    </Collapsible>
  );
}
