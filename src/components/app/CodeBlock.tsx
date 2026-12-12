import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CopyButton } from "./CopyButton";
import { cn } from "@/lib/utils";
import { Markdown } from "./Markdown";

/** Preformatted text with a copy button: commands, snippets, raw frames. */
export function CodeBlock({ code, className, language }: { code: string; className?: string; language?: string }) {
  return (
    <div className={cn("group relative rounded-lg border bg-muted/40", className)}>
      {language && <div className="border-b px-3 py-1 font-mono text-[10.5px] text-muted-foreground uppercase">{language}</div>}
      <pre className="max-h-96 overflow-auto p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">{code}</pre>
      <div className="absolute top-1.5 right-1.5 opacity-0 transition-opacity group-hover:opacity-100">
        <CopyButton text={code} />
      </div>
    </div>
  );
}

/** A titled block that starts closed: secondary detail a reader may want. */
export function Disclosure({ title, children, defaultOpen = false }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <Collapsible defaultOpen={defaultOpen} className="group/disc">
      <CollapsibleTrigger className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3.5 transition-transform group-data-[state=open]/disc:rotate-90" />
        {title}
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2">{children}</CollapsibleContent>
    </Collapsible>
  );
}

/** A model's answer, set apart from the JSON it came in, rendered as markdown. */
export function Answer({ children }: { children: string }) {
  return (
    <div className="rounded-lg border-l-2 border-primary bg-primary/5 px-3.5 py-2.5 text-sm">
      <Markdown text={children} />
    </div>
  );
}
