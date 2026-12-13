// Which engines have which built-in tools on this deployment, read from the
// gateway for each engine's default model. Rows are the kinds the provider
// runs; a cell's tooltip is that engine's own description and options. An
// engine with none is listed under the table with why, not as a column of
// dashes. A column's button moves the form to that engine.

import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ENGINES } from "@/endpoints/fields";
import { errorDetail } from "@/lib/errors";
import { kindLabel, providerTools, type ModelTools } from "@/lib/builtin-tools";
import { cn } from "@/lib/utils";
import { iconFor, useEngineTools } from "./model-tools";

const COMPARED = ENGINES.filter((e) => e !== "auto");

function whyNone(engine: string, tools: ModelTools | undefined, error: unknown): string {
  if (error) return errorDetail(error) || "unavailable on this deployment";
  if (!tools) return "…";
  if (tools.specs === null) return "this gateway predates built-in tools";
  if (engine === "openai") return "Chat Completions has none; use openai-responses";
  return `none on its default model, ${tools.model || "unnamed"}; other models may have some`;
}

export function ToolCompare({
  open,
  onOpenChange,
  current,
  onUse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: string;
  onUse: (engine: string) => void;
}) {
  const results = useEngineTools(COMPARED, open);
  const all = COMPARED.map((engine, i) => ({ engine, query: results[i] }));
  const columns = all.filter(({ query }) => providerTools(query.data?.specs ?? null).length > 0);
  const empty = all.filter(({ query }) => !query.isLoading && !providerTools(query.data?.specs ?? null).length);
  const kinds = [...new Set(columns.flatMap(({ query }) => providerTools(query.data?.specs ?? null).map((s) => s.kind)))];
  const loading = all.some((c) => c.query.isLoading);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Built-in tools by engine</DialogTitle>
          <DialogDescription>
            What each engine's default model offers on this deployment. Tools the deployment turns off are left out. Hover a check for that
            engine's description and options; pick a model on the form to see its own list.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40">
              <tr>
                <th className="sticky left-0 z-10 min-w-40 bg-muted/60 px-3 py-2 font-medium backdrop-blur">Tool</th>
                {columns.map(({ engine, query }) => (
                  <th key={engine} className={cn("min-w-32 px-2 py-2 align-top font-normal", engine === current && "bg-primary/10")}>
                    <div className="font-mono text-[11.5px] font-medium text-foreground">{engine}</div>
                    <div className="truncate font-mono text-[10.5px] text-muted-foreground">{query.data?.model}</div>
                    <Button
                      size="sm"
                      variant={engine === current ? "secondary" : "outline"}
                      className="mt-1.5 h-6 px-2 text-[11px]"
                      disabled={engine === current}
                      onClick={() => onUse(engine)}
                    >
                      {engine === current ? "In use" : "Use"}
                    </Button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {kinds.map((kind) => {
                const Icon = iconFor(kind);
                return (
                  <tr key={kind} className="border-t">
                    <th scope="row" className="sticky left-0 z-10 bg-background px-3 py-2 align-middle font-normal">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Icon className="size-3.5 text-primary" />
                        {kindLabel(kind)}
                      </div>
                      <code className="text-[10px] text-muted-foreground">{kind}</code>
                    </th>
                    {columns.map(({ engine, query }) => {
                      const spec = query.data?.specs?.[kind];
                      return (
                        <td key={engine} className={cn("px-2 py-2 align-middle", engine === current && "bg-primary/5")}>
                          {spec && spec.runs_on === "provider" ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  tabIndex={0}
                                  className="inline-flex items-center gap-1 rounded text-emerald-600 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-emerald-400"
                                >
                                  <Check className="size-4" aria-label={`${kindLabel(kind)} on ${engine}`} />
                                  <span className="text-[10.5px] text-muted-foreground">
                                    {spec.options.length
                                      ? `${spec.options.length} option${spec.options.length === 1 ? "" : "s"}`
                                      : "no options"}
                                  </span>
                                  {spec.beta && <span className="text-[9.5px] text-muted-foreground uppercase">beta</span>}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-xs">
                                {spec.description}
                                {spec.options.length ? ` Options: ${spec.options.map((o) => o.name).join(", ")}.` : ""}
                                {!spec.with_own_tools ? " Can't share a turn with your own tools." : ""}
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <Minus className="size-4 text-muted-foreground/40" aria-label={`no ${kindLabel(kind)} on ${engine}`} />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {loading && (
                <tr className="border-t">
                  <td colSpan={columns.length + 1} className="p-3">
                    <Skeleton className="h-6 w-full" />
                  </td>
                </tr>
              )}
              {!loading && !kinds.length && (
                <tr className="border-t">
                  <td colSpan={columns.length + 1} className="p-4 text-center text-muted-foreground">
                    No engine offers a built-in tool here. They ship off; an operator allows them in <code>config/models.json</code>.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {empty.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium">No built-in tools</p>
            <ul className="grid gap-x-4 gap-y-0.5 text-xs text-muted-foreground sm:grid-cols-2">
              {empty.map(({ engine, query }) => (
                <li key={engine} className="min-w-0 truncate">
                  <span className="font-mono text-foreground">{engine}</span>: {whyNone(engine, query.data, query.error)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
