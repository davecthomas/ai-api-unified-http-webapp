// POST /v1/conversations/turn as a chat, with a tool loop. The history and
// the loop live in components/chat/session.ts; this screen draws them.
//
// The prompts come first: engine and model, the system prompt, then the chat
// and the message box. Every kind of tool and every other option sits below
// them, in panels that fold: the built-in tools the provider runs, the
// built-in tools you run, your own functions, and More options.
// The fail-fast turn sets a short request_timeout_seconds with retry_policy
// "none". So one call gets one attempt, and a timeout surfaces as a 504 rather
// than as two silent SDK retries.

import { useEffect, useMemo, useRef } from "react";
import { MessagesSquare, Play, RotateCcw, Timer } from "lucide-react";
import { BuiltinToolsPicker } from "@/components/builtin/BuiltinToolsPicker";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/Panel";
import { Note } from "@/components/app/Section";
import { FieldControl, isWide } from "@/components/request/FieldControl";
import { Composer } from "@/components/chat/Composer";
import { FunctionTools } from "@/components/chat/FunctionTools";
import { useField } from "@/stores/forms";
import { Message } from "@/components/chat/Message";
import { PendingTools } from "@/components/chat/PendingTools";
import { answerPending, continuePaused, DEFAULT_SYSTEM, failFast, resetHistory, sendMessage, useSession } from "@/components/chat/session";
import { shared } from "@/endpoints/fields";
import { cn } from "@/lib/utils";
import { humanize, parseJson } from "@/lib/format";
import { picked } from "@/lib/tools";
import { TOOL_TEMPLATES } from "./picker-presets";
import { SYSTEM_PROMPTS } from "@/endpoints/examples";
import type { Choice, EndpointSpec, FieldSpec, ScreenProps } from "@/endpoints/types";

const FIELDS: FieldSpec[] = [
  shared.engine(),
  shared.model(),
  {
    name: "system_prompt",
    type: "text",
    value: "You are terse.",
    optional: true,
    quick: SYSTEM_PROMPTS,
    placeholder: DEFAULT_SYSTEM,
  },
  { name: "message", type: "textarea", value: "My favorite color is teal. Reply OK." },
  {
    name: "attach",
    label: "Attach files",
    type: "file",
    multiple: true,
    accept: "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/*,.md,.json,.xml,.csv",
    optional: true,
  },
  { name: "stream", type: "checkbox", value: false, hint: "chunks as they arrive, then the whole turn" },
  { name: "builtin_tools", type: "builtin_tools", value: "", optional: true },
  // The page's own functions that are on, as a comma list of names.
  { name: "page_tools", label: "Your functions", type: "text", value: "", optional: true },
  shared.maxTokens("512"),
  shared.temperature(),
  shared.thinking(),
  { name: "include_thinking", type: "checkbox", value: false, more: true, hint: "return the model's reasoning as thinking_text" },
  shared.timeout(),
  shared.retry(),
  ...shared.routing({ limits: true }),
  shared.fallback(),
  shared.responseCache(),
  shared.cache(),
  shared.providerOptions(),
  {
    name: "tool_choice",
    label: "Force a tool",
    type: "text",
    value: "",
    optional: true,
    more: true,
    placeholder: "the model decides",
    hint: "the model must call this tool; refused on models that take no forced choice",
  },
  {
    name: "tools",
    label: "Your own tools",
    type: "json",
    value: "",
    optional: true,
    more: true,
    rows: 6,
    templates: TOOL_TEMPLATES,
    hint: "a list of {name, description, input_schema}; their calls wait for results you type. Add defer_loading: true to leave a tool out of the prompt until the model searches for it",
  },
];

/** Tool names this turn can offer: the page's functions that are on, and any you pasted. */
function offeredTools(pageTools: unknown, tools: string): Choice[] {
  const page = picked(pageTools).map((t) => ({ value: t.name, label: t.name, description: t.description, group: "Your functions" }));
  const own = (parseJson<{ name?: string; description?: string }[]>(tools) || [])
    .filter((t) => t && typeof t.name === "string")
    .map((t) => ({ value: String(t.name), label: String(t.name), description: t.description, group: "Your tools" }));
  return [...page, ...own];
}

// At the top: what answers and how it is told to behave.
const TOP = new Set(["engine", "model", "system_prompt"]);
// The composer draws these itself; the tool panels draw the other two.
const ELSEWHERE = new Set(["message", "attach", "stream", "page_tools", "builtin_tools"]);
const BUILTIN = FIELDS.find((f) => f.name === "builtin_tools")!;

function Prompts({ spec }: { spec: EndpointSpec }) {
  return (
    <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2">
      {FIELDS.filter((f) => TOP.has(f.name)).map((f) => (
        <div key={f.name} className={cn(f.name === "system_prompt" && "@lg:col-span-2")}>
          <FieldControl endpoint={spec} field={{ ...f, hint: undefined }} />
        </div>
      ))}
    </div>
  );
}

function ToolsAndOptions({ spec }: { spec: EndpointSpec }) {
  const options = FIELDS.filter((f) => !TOP.has(f.name) && !ELSEWHERE.has(f.name));
  const [pageTools] = useField(spec, "page_tools");
  const [tools] = useField(spec, "tools");
  const toolChoices = useMemo(() => offeredTools(pageTools, String(tools ?? "")), [pageTools, tools]);
  const ownTools = picked(pageTools).length > 0 || Boolean(String(tools ?? "").trim());
  return (
    <div className="space-y-3">
      <BuiltinToolsPicker endpoint={spec} field={BUILTIN} ownTools={ownTools} callerRun />
      <FunctionTools spec={spec} />
      <Panel
        id={`${spec.id}.options`}
        title="More options"
        summary={<span className="font-mono">{options.map((f) => f.label || humanize(f.name)).join(", ")}</span>}
      >
        <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
          {options.map((f) => (
            <div key={f.name} className={cn("empty:hidden", (isWide(f) || f.name === "thinking") && "@xl:col-span-2")}>
              <FieldControl
                endpoint={spec}
                field={
                  f.name === "tool_choice"
                    ? {
                        ...f,
                        choices: toolChoices,
                        hint: toolChoices.length
                          ? f.hint
                          : "Turn on one of your functions, or paste your own below, to have names to force",
                      }
                    : f
                }
              />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function Empty() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
        <MessagesSquare className="size-5" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium">No turns yet</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          Send one, then ask "What is my favorite color?" to watch the conversation token carry context. To try a tool, turn one on below
          the message box, then ask something that needs it. "Look up a ticket" turns on that function for you.
        </p>
      </div>
    </div>
  );
}

/** The conversation's own fields; its engine follows the provider switch like any other. */
export const CONVERSATION_FIELDS: readonly FieldSpec[] = FIELDS;

export function Conversation({ endpoint }: ScreenProps) {
  // The registry declares no fields for this screen; the form store and the
  // field controls read them from this spec.
  const spec = useMemo<EndpointSpec>(() => ({ ...endpoint, fields: FIELDS }), [endpoint]);
  const { transcript, pending, paused, busy, messages } = useSession();
  const scroller = useRef<HTMLDivElement>(null);

  // Follow the newest turn, streaming text included.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript]);

  return (
    <div className="@container flex flex-col gap-4">
      <Prompts spec={spec} />

      <div
        ref={scroller}
        aria-live="polite"
        className={cn(
          "overflow-y-auto rounded-xl border bg-background/40 [scrollbar-width:thin]",
          transcript.length && "max-h-[60vh] min-h-48",
        )}
      >
        {transcript.length ? (
          <div className="space-y-4 p-4">
            {transcript.map((entry) => (
              <Message key={entry.id} entry={entry} />
            ))}
          </div>
        ) : (
          <Empty />
        )}
      </div>

      {paused && !busy && (
        <Button size="sm" className="self-start" onClick={() => continuePaused(spec)}>
          <Play />
          Continue the paused turn
        </Button>
      )}

      {pending && (
        <PendingTools key={pending.map((c) => c.id).join()} calls={pending} onSubmit={(answers) => answerPending(spec, answers)} />
      )}

      <Composer spec={spec} busy={busy} onSend={() => sendMessage(spec)} />

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => failFast(spec)}>
          <Timer />
          Fail-fast turn
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-muted-foreground"
          disabled={busy || (!messages.length && !transcript.length)}
          onClick={resetHistory}
        >
          <RotateCcw />
          Reset history
          <span className="font-mono text-xs tabular">({messages.length} messages)</span>
        </Button>
      </div>

      <ToolsAndOptions spec={spec} />

      <Note>
        History lives in this page because the service is stateless. When the model calls one of your functions, this page runs it and sends
        the result in the next turn, until the model stops asking. Fail-fast sends one attempt with a 0.5 s deadline (or yours): a slow
        answer comes back as 504 provider_timeout instead of the SDK retrying it. Once the history holds a provider's tool call, only that
        provider's models can read it.
      </Note>
    </div>
  );
}
