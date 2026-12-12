import { useMemo, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const TOKEN = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;
const HIGHLIGHT_LIMIT = 200_000;

function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(TOKEN)) {
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const token = match[0];
    let cls = "json-number";
    if (token.startsWith('"')) cls = /:\s*$/.test(token) ? "json-key" : "json-string";
    else if (token === "true" || token === "false") cls = "json-bool";
    else if (token === "null") cls = "json-null";
    out.push(
      <span key={key++} className={cls}>
        {token}
      </span>,
    );
    last = at + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Text as it arrived; JSON is highlighted, anything else is shown plain. */
export function JsonView({ text, className }: { text: string; className?: string }) {
  const content = useMemo(() => {
    const trimmed = text.trimStart();
    const looksJson = trimmed.startsWith("{") || trimmed.startsWith("[");
    return looksJson && text.length < HIGHLIGHT_LIMIT ? highlight(text) : text;
  }, [text]);
  return (
    <pre className={cn("font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]", className)}>{content}</pre>
  );
}
