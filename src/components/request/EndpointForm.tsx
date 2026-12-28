// A declared endpoint's form. The fields that matter come first and the rest
// sit under "More options", with worked examples on top and what the route is
// for below.

import { ChevronRight, Info } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { FieldControl, isWide } from "./FieldControl";
import { cn } from "@/lib/utils";
import { humanize } from "@/lib/format";
import { useForms } from "@/stores/forms";
import type { EndpointSpec, FieldSpec } from "@/endpoints/types";

function FieldGrid({ endpoint, fields }: { endpoint: EndpointSpec; fields: FieldSpec[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
      {fields.map((field) => (
        // A field that does not apply draws nothing, and leaves no gap.
        <div key={field.name} className={cn("empty:hidden", isWide(field) && "@xl:col-span-2")}>
          <FieldControl endpoint={endpoint} field={field} />
        </div>
      ))}
    </div>
  );
}

export function EndpointForm({ endpoint }: { endpoint: EndpointSpec }) {
  const fields = endpoint.fields || [];
  const main = fields.filter((f) => !f.more);
  const more = fields.filter((f) => f.more);
  const setValues = useForms((s) => s.setValues);

  return (
    <div className="@container space-y-5">
      {endpoint.presets && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Examples</span>
          {endpoint.presets.map((preset) => (
            <Button
              key={preset.label}
              variant="outline"
              size="xs"
              onClick={() =>
                setValues(
                  endpoint.id,
                  Object.fromEntries(
                    Object.entries(preset.values).map(([k, v]) => [k, v && typeof v === "object" ? JSON.stringify(v, null, 2) : String(v)]),
                  ),
                )
              }
            >
              {preset.label}
            </Button>
          ))}
        </div>
      )}

      {main.length > 0 ? (
        <FieldGrid endpoint={endpoint} fields={main} />
      ) : (
        <p className="text-sm text-muted-foreground">This route takes no input. Send it as it is.</p>
      )}

      {more.length > 0 && (
        <Collapsible className="group/more rounded-lg border">
          <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium whitespace-nowrap">
            <ChevronRight className="size-4 text-muted-foreground transition-transform group-data-[state=open]/more:rotate-90" />
            More options
            <span className="truncate font-mono text-xs font-normal text-muted-foreground">
              {more.map((f) => f.label || humanize(f.name)).join(", ")}
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent className="border-t p-3">
            <FieldGrid endpoint={endpoint} fields={more} />
          </CollapsibleContent>
        </Collapsible>
      )}

      {endpoint.note && (
        <div className="flex gap-2.5 rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <p>{endpoint.note}</p>
        </div>
      )}
    </div>
  );
}
