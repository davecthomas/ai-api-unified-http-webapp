// Your own functions: the other kind of tool. Your app defines them in the
// turn's tools list, the model asks for one, your code runs it, and the next
// turn carries the result back. The gateway only carries the definitions and
// the calls. Two samples run in this page, so the loop can be watched without
// a backend; pasted definitions wait for the results you type.

import { Clock, Ticket, Wrench, type LucideIcon } from "lucide-react";
import { Panel } from "@/components/app/Panel";
import { CheckCard } from "@/components/builtin/CheckCard";
import { useField } from "@/stores/forms";
import { parseJson } from "@/lib/format";
import { pickedNames, toggled, TOOLS } from "@/lib/tools";
import type { EndpointSpec } from "@/endpoints/types";

const SAMPLES: Record<string, { title: string; icon: LucideIcon; footnote: string }> = {
  lookup_ticket: { title: "Look up a ticket", icon: Ticket, footnote: "Sample data in this page: tickets TCK-1042 to TCK-1044" },
  get_current_time: { title: "Current time", icon: Clock, footnote: "Reads this browser's clock" },
};

export function FunctionTools({ spec }: { spec: EndpointSpec }) {
  const [raw, setRaw] = useField(spec, "page_tools");
  const [own] = useField(spec, "tools");
  const on = pickedNames(raw);
  const pasted = (parseJson<{ name?: unknown }[]>(String(own ?? "")) || []).filter((t) => t && typeof t.name === "string").length;
  const names = TOOLS.filter((t) => on.includes(t.name)).map((t) => SAMPLES[t.name]?.title ?? t.name);
  if (pasted) names.push(`${pasted} pasted`);
  return (
    <Panel
      id={`${spec.id}.functions`}
      title="Your functions"
      code="tools"
      defaultOpen
      summary={names.length ? <span className="text-foreground">{names.join(", ")}</span> : `none on · ${TOOLS.length} samples`}
      className="space-y-2"
    >
      <p className="text-xs text-muted-foreground">
        Functions in your own app, which a built-in tool can't reach: your database, your APIs. The model asks for one, your code runs it,
        and the next turn sends the result back. The gateway carries the definitions and the calls, and runs nothing itself. These two run
        in this page.
      </p>
      <div className="grid gap-2 @xl:grid-cols-2" role="group" aria-label="Your functions">
        {TOOLS.map((tool) => {
          const sample = SAMPLES[tool.name];
          return (
            <CheckCard
              key={tool.name}
              icon={sample?.icon ?? Wrench}
              title={sample?.title ?? tool.name}
              code={tool.name}
              description={tool.description}
              footnote={sample?.footnote}
              on={on.includes(tool.name)}
              onToggle={() => setRaw(toggled(raw, tool.name))}
            />
          );
        })}
      </div>
      <p className="text-[11.5px] text-muted-foreground">
        {pasted
          ? `Plus ${pasted} of your own from Your own tools, under System prompt & options. A call to one waits for the result you type.`
          : "To try your own definitions, paste them in Your own tools, under System prompt & options. A call to one waits for the result you type."}
      </p>
    </Panel>
  );
}
