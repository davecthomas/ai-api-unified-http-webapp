// Who calls are made for: a customer and a project, sent as tags on every model
// call. It sits in the sidebar's footer, as in the sample console.

import { Settings2, UserRound } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { list, problemsOf, useActingAs } from "@/stores/context";
import { useConnection } from "@/stores/connection";
import { useUi } from "@/stores/ui";

const NONE = "__none__";

function Picker({
  label,
  options,
  value,
  none,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  none: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
      <Select value={value && options.includes(value) ? value : NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
        <SelectTrigger size="sm" className="h-7 w-full min-w-0 bg-background/60 px-2 font-mono text-[11.5px] [&>span]:truncate">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE} className="text-xs">
            {none}
          </SelectItem>
          {options.map((o) => (
            <SelectItem key={o} value={o} className="font-mono text-xs">
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function ActingAs() {
  const ctx = useActingAs();
  const held = useConnection((s) => s.held);
  const hold = useConnection((s) => s.hold);
  const openDialog = useUi((s) => s.setActingAsOpen);
  const problems = problemsOf(ctx);

  return (
    <div className="space-y-2 rounded-lg border bg-background/40 p-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <UserRound className="size-3.5 text-primary" />
          Acting as
        </span>
        <Button variant="ghost" size="icon-xs" aria-label="Tags, headers, and profile" onClick={() => openDialog(true)}>
          <Settings2 />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Picker
          label="Customer"
          options={list(ctx.customers)}
          value={ctx.customer}
          none="none"
          onChange={(customer) => ctx.update({ customer })}
        />
        <Picker
          label="Project"
          options={list(ctx.projects)}
          value={ctx.project}
          none="none"
          onChange={(project) => ctx.update({ project })}
        />
      </div>
      {ctx.profile && <p className="truncate font-mono text-[11px] text-muted-foreground">profile {ctx.profile}</p>}
      {ctx.purpose.trim() && <p className="truncate font-mono text-[11px] text-muted-foreground">purpose {ctx.purpose.trim()}</p>}
      {problems.length > 0 && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400">The gateway will refuse a tag. Open the settings to fix it.</p>
      )}
      {held && (
        <div className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200">
          <p>Calls go out with {held.describe}.</p>
          <button type="button" className="font-medium underline underline-offset-2" onClick={() => hold(null)}>
            Use the API key again
          </button>
        </div>
      )}
    </div>
  );
}
