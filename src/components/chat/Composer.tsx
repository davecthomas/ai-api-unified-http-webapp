// The message box: text, attachments, the two switches a turn most often
// flips (stream, the page's tools), and Send. ⌘↵ sends from the box.

import { useRef } from "react";
import { Loader2, Paperclip, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { QuickValues } from "@/components/pickers/ValueHelpers";
import { kb } from "@/lib/format";
import { useField } from "@/stores/forms";
import { readFile } from "@/lib/files";
import type { EndpointSpec, FileData } from "@/endpoints/types";

// Messages worth sending first. The last two need the page's tools, so
// picking one turns them on.
const STARTERS: { label: string; text: string; tools?: boolean }[] = [
  { label: "Tell it something", text: "My favorite color is teal. Reply OK." },
  { label: "Ask it back", text: "What is my favorite color?" },
  { label: "Summarize", text: "Summarize our conversation so far in five words." },
  { label: "Look up a ticket", text: "What's the status of ticket TCK-1042, and who has it?", tools: true },
  { label: "Ask the time", text: "What time is it for me right now?", tools: true },
];

function Toggle({ spec, name, label, hint }: { spec: EndpointSpec; name: string; label: string; hint: string }) {
  const [raw, setRaw] = useField(spec, name);
  const id = `${spec.id}-composer-${name}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center gap-1.5">
          <Switch id={id} size="sm" checked={Boolean(raw)} onCheckedChange={(v) => setRaw(v)} />
          <Label htmlFor={id} className="cursor-pointer text-xs font-normal text-muted-foreground">
            {label}
          </Label>
        </div>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

export function Composer({ spec, busy, onSend }: { spec: EndpointSpec; busy: boolean; onSend: () => void }) {
  const [message, setMessage] = useField(spec, "message");
  const [attach, setAttach] = useField(spec, "attach");
  const files = (attach as FileData[]) || [];
  const accept = (spec.fields || []).find((f) => f.name === "attach")?.accept;
  const [, setPageTools] = useField(spec, "page_tools");
  const input = useRef<HTMLInputElement>(null);
  const text = typeof message === "string" ? message : "";
  const start = (picked: string) => {
    setMessage(picked);
    if (STARTERS.find((s) => s.text === picked)?.tools) setPageTools(true);
  };

  return (
    <div className="rounded-xl border bg-card shadow-xs transition-shadow focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
      <Textarea
        value={text}
        rows={3}
        placeholder="Message the model…"
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            if (!busy) onSend();
          }
        }}
        className="max-h-60 min-h-20 resize-none border-0 bg-transparent px-3.5 py-3 text-[13.5px] shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 px-3 pb-2">
          {files.map((f, i) => (
            <li
              key={`${f.filename}-${i}`}
              className="inline-flex items-center gap-1 rounded-md bg-muted py-0.5 pr-0.5 pl-2 font-mono text-[11px]"
            >
              <Paperclip className="size-3 text-muted-foreground" />
              {f.filename} · {kb(f.size)}
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Remove ${f.filename}`}
                onClick={() => setAttach(files.filter((_, j) => j !== i))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 px-3.5 pb-2.5">
        <span className="text-xs text-muted-foreground">Try</span>
        <QuickValues options={STARTERS.map((s) => [s.text, s.label] as const)} value={text} onPick={start} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-2 py-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Attach files" onClick={() => input.current?.click()}>
              <Paperclip />
            </Button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64">
            Sent as media parts in this message; every later turn sends them again, and the provider bills for them
          </TooltipContent>
        </Tooltip>
        <input
          ref={input}
          type="file"
          multiple
          accept={accept}
          className="sr-only"
          onChange={async (e) => {
            const chosen = await Promise.all([...(e.target.files || [])].map(readFile));
            setAttach([...files, ...chosen]);
            e.target.value = "";
          }}
        />
        <Toggle spec={spec} name="stream" label="Stream" hint="Chunks as they arrive, then the whole turn" />
        <Toggle spec={spec} name="page_tools" label="Page tools" hint="Offer lookup_ticket and get_current_time, answered by this page" />
        <Button size="sm" className="ml-auto" disabled={busy || !text.trim()} onClick={onSend}>
          {busy ? <Loader2 className="animate-spin" /> : <Send />}
          Send
          <Kbd className="ml-1 bg-primary-foreground/15 text-primary-foreground max-md:hidden pointer-coarse:hidden">⌘↵</Kbd>
        </Button>
      </div>
    </div>
  );
}
