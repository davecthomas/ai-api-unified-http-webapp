// Calls to tools you pasted in yourself: the loop stops here and waits for
// the results you type, one JSON object per call.

import { useState } from "react";
import { CornerDownLeft, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ToolCall } from "./session";

export function PendingTools({ calls, onSubmit }: { calls: ToolCall[]; onSubmit: (drafts: Record<string, string>) => void }) {
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(calls.map((c) => [c.id, JSON.stringify({ output: `result for ${c.name}` })])),
  );
  return (
    <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3.5">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Wrench className="size-4 text-amber-600 dark:text-amber-400" />
        Your tools were called
        <span className="text-xs font-normal text-muted-foreground">Type each result as a JSON object, then send them back.</span>
      </div>
      {calls.map((call) => (
        <div key={call.id} className="space-y-1">
          <label htmlFor={`pending-${call.id}`} className="block truncate font-mono text-[12px]">
            <span className="font-semibold">{call.name}</span>
            <span className="text-muted-foreground">({JSON.stringify(call.input)})</span>
          </label>
          <Textarea
            id={`pending-${call.id}`}
            rows={2}
            spellCheck={false}
            value={drafts[call.id] ?? ""}
            onChange={(e) => setDrafts((d) => ({ ...d, [call.id]: e.target.value }))}
            className="min-h-12 font-mono text-[12px]"
          />
        </div>
      ))}
      <Button size="sm" onClick={() => onSubmit(drafts)}>
        <CornerDownLeft />
        Send these results
      </Button>
    </div>
  );
}
