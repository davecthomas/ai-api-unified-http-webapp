// The markdown renderer and its parser are most of a megabyte of the bundle,
// and nothing needs them until an answer arrives. Until they load, the text
// shows as it is, so nothing waits on the chunk.

import { lazy, Suspense } from "react";
import { cn } from "@/lib/utils";

const MarkdownView = lazy(() => import("./MarkdownView"));

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <Suspense fallback={<p className={cn("whitespace-pre-wrap [overflow-wrap:anywhere]", className)}>{text}</p>}>
      <MarkdownView text={text} className={className} />
    </Suspense>
  );
}
