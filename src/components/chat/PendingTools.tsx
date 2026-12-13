// Calls the page can't answer: the loop stops here and waits for you. Your
// own tools take a JSON object; a built-in kind you run (shell, text editor,
// memory, apply patch) takes its output as text; an MCP call asks to be
// approved or denied.

import { useState } from "react";
import { Check, CornerDownLeft, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { kindLabel } from "@/lib/builtin-tools";
import { parseJson } from "@/lib/format";
import { iconFor } from "@/components/builtin/model-tools";
import type { Answer, ToolCall } from "./session";

type Draft = { text: string; failed: boolean; approve: boolean };

/** What a call is: your tool, a built-in kind you run, or an MCP approval. */
function sortOf(call: ToolCall): "own" | "builtin" | "approval" {
  if (call.builtin_tool === "mcp") return "approval";
  return call.builtin_tool ? "builtin" : "own";
}

/** The part of a built-in call a person reads first: the command, the path, the patch. */
export function gist(input: Record<string, unknown>): string {
  for (const key of ["command", "cmd", "path", "patch", "input"]) {
    const value = input?.[key];
    if (typeof value === "string" && value.trim()) return value;
    if (Array.isArray(value) && value.every((v) => typeof v === "string")) return value.join(" ");
  }
  return JSON.stringify(input);
}

/** The tool_result a draft sends. The gateway takes only a JSON object. */
export function answerFor(call: ToolCall, draft: Draft): Answer {
  const sort = sortOf(call);
  if (sort === "approval") return { result: { approve: draft.approve }, is_error: false };
  if (sort === "builtin") return { result: { output: draft.text }, is_error: draft.failed };
  const parsed = parseJson<unknown>(draft.text);
  const result =
    parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { output: draft.text };
  return { result, is_error: false };
}

export function PendingTools({ calls, onSubmit }: { calls: ToolCall[]; onSubmit: (answers: Record<string, Answer>) => void }) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      calls.map((c) => [
        c.id,
        { text: sortOf(c) === "own" ? JSON.stringify({ output: `result for ${c.name}` }) : "", failed: false, approve: true },
      ]),
    ),
  );
  const update = (id: string, change: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...change } }));
  const onlyOwn = calls.every((c) => sortOf(c) === "own");

  return (
    <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm font-medium">
        <span className="flex items-center gap-2">
          <Wrench className="size-4 text-amber-600 dark:text-amber-400" />
          {onlyOwn ? "Your tools were called" : "The model is waiting on you"}
        </span>
        <span className="text-xs font-normal text-muted-foreground">
          {onlyOwn ? "Type each result as a JSON object, then send them back." : "Answer each request, then send them back."}
        </span>
      </div>
      {calls.map((call) => {
        const draft = drafts[call.id];
        const sort = sortOf(call);
        const boxId = `pending-${call.id}`;
        if (sort === "own")
          return (
            <div key={call.id} className="space-y-1">
              <label htmlFor={boxId} className="block truncate font-mono text-[12px]">
                <span className="font-semibold">{call.name}</span>
                <span className="text-muted-foreground">({JSON.stringify(call.input)})</span>
              </label>
              <Textarea
                id={boxId}
                rows={2}
                spellCheck={false}
                value={draft.text}
                onChange={(e) => update(call.id, { text: e.target.value })}
                className="min-h-12 font-mono text-[12px]"
              />
            </div>
          );
        const Icon = iconFor(call.builtin_tool || "");
        const kind = kindLabel(call.builtin_tool || "");
        if (sort === "approval")
          return (
            <div key={call.id} className="space-y-1.5" role="group" aria-label={`MCP approval for ${call.name}`}>
              <p className="text-[12px]">
                <Icon className="mr-1 inline size-3.5" />
                MCP asks to call <span className="font-mono font-semibold">{call.name}</span>
                <span className="block truncate font-mono text-[11.5px] text-muted-foreground">{JSON.stringify(call.input)}</span>
              </p>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={draft.approve ? "approve" : "deny"}
                onValueChange={(v) => v && update(call.id, { approve: v === "approve" })}
              >
                <ToggleGroupItem value="approve" aria-label="Approve">
                  <Check /> Approve
                </ToggleGroupItem>
                <ToggleGroupItem value="deny" aria-label="Deny">
                  <X /> Deny
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          );
        return (
          <div key={call.id} className="space-y-1">
            <label htmlFor={boxId} className="block text-[12px]">
              <Icon className="mr-1 inline size-3.5" />
              {kind} <span className="text-muted-foreground">({call.name}) wants:</span>
              <code className="mt-0.5 block truncate rounded bg-muted px-1.5 py-0.5 text-[11.5px]">{gist(call.input)}</code>
            </label>
            <Textarea
              id={boxId}
              rows={3}
              spellCheck={false}
              placeholder='Paste what it printed, or what happened. Sent as {"output": …}.'
              value={draft.text}
              onChange={(e) => update(call.id, { text: e.target.value })}
              className="min-h-16 font-mono text-[12px]"
            />
            <div className="flex items-center gap-1.5">
              <Checkbox id={`${boxId}-failed`} checked={draft.failed} onCheckedChange={(v) => update(call.id, { failed: v === true })} />
              <Label htmlFor={`${boxId}-failed`} className="text-[11.5px] font-normal text-muted-foreground">
                It failed (sends is_error)
              </Label>
            </div>
          </div>
        );
      })}
      <Button size="sm" onClick={() => onSubmit(Object.fromEntries(calls.map((c) => [c.id, answerFor(c, drafts[c.id])])))}>
        <CornerDownLeft />
        Send {calls.length === 1 ? "this answer" : "these answers"}
      </Button>
    </div>
  );
}
