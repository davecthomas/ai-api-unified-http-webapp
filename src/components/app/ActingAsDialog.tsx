// The rest of "Acting as": the tag lists, more tags, attribution headers,
// and the model profile.

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { HEADER_FIELDS, attributionHeadersOf, problemsOf, tagsOf, useActingAs, type ContextValues } from "@/stores/context";
import { useUi } from "@/stores/ui";

function Text({ id, label, hint, placeholder }: { id: keyof ContextValues; label: string; hint?: string; placeholder?: string }) {
  const value = useActingAs((s) => s[id]) as string;
  const update = useActingAs((s) => s.update);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`ctx-${id}`} className="text-xs">
        {label}
      </Label>
      <Input
        id={`ctx-${id}`}
        value={value}
        placeholder={placeholder}
        onChange={(e) => update({ [id]: e.target.value } as Partial<ContextValues>)}
        spellCheck={false}
        autoComplete="off"
        className="h-8 font-mono text-[12.5px]"
      />
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ActingAsDialog() {
  const open = useUi((s) => s.actingAsOpen);
  const setOpen = useUi((s) => s.setActingAsOpen);
  const ctx = useActingAs();
  const tags = tagsOf(ctx);
  const headers = attributionHeadersOf(ctx);
  const problems = problemsOf(ctx);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Acting as</DialogTitle>
          <DialogDescription>
            Tags go on every model call and onto its cost events as tag_&lt;name&gt;. Attribution headers feed the gateway's own rollups.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Text id="customers" label="Customers" hint="comma-separated; offered in the sidebar" />
            <Text id="projects" label="Projects" hint="comma-separated; offered in the sidebar" />
          </div>
          <Text
            id="purpose"
            label="Purpose"
            hint="what these calls are for: a short fixed label, its own field on each cost event. Sent only with the API key"
            placeholder="summarize_ticket"
          />
          <Text id="extra" label="More tags" hint="name=value, comma-separated" placeholder="feature=summaries, ab_bucket=b" />
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <Switch id="ctx-mirror" checked={ctx.mirror} onCheckedChange={(mirror) => ctx.update({ mirror })} />
            <div className="space-y-0.5">
              <Label htmlFor="ctx-mirror">Mirror into the gateway's rollups</Label>
              <p className="text-xs text-muted-foreground">
                Also send the customer as X-Caller-Id and the project as X-Project-Id, so GET /v1/costs/summary groups spend the same way.
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {HEADER_FIELDS.map((f) => (
              <Text key={f.key} id={f.key} label={f.header} hint={f.hint} />
            ))}
          </div>
          <Text id="profile" label="X-Model-Profile" hint="a profile registered under this key; sent only on the routes that take it" />
          <div className="space-y-1 rounded-lg bg-muted/50 p-3 font-mono text-[11.5px] leading-relaxed">
            <p>tags {tags ? JSON.stringify(tags) : "none"}</p>
            {ctx.purpose.trim() && <p>purpose {ctx.purpose.trim()}</p>}
            {Object.keys(headers).length > 0 && (
              <p>
                headers{" "}
                {Object.entries(headers)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(", ")}
              </p>
            )}
            {problems.length > 0 && <p className="text-amber-600 dark:text-amber-400">the gateway will refuse: {problems.join("; ")}</p>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
