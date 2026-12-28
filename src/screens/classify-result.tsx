// What a classify route answered: the pick, how sure the classifier is, and
// the probability it gave every option. A chat engine gives the pick alone.

import { Badge } from "@/components/ui/badge";
import { Note, Section } from "@/components/app/Section";
import { cn } from "@/lib/utils";
import type { AfterContext, Body } from "@/endpoints/types";

export const percent = (p: number) => `${(p * 100).toFixed(p > 0 && p < 0.1 ? 1 : 0)}%`;

/** One bar per option, the likeliest first unless the order means something. */
export function Probabilities({ values, picked, order }: { values: Record<string, number>; picked?: string | null; order?: string[] }) {
  const names = order?.filter((n) => n in values) ?? Object.keys(values).sort((a, b) => values[b] - values[a]);
  return (
    <ul className="space-y-1.5">
      {names.map((name) => (
        <li key={name} className="space-y-0.5">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className={cn("min-w-0 truncate", name === picked ? "font-semibold" : "text-muted-foreground")}>{name}</span>
            <span className="font-mono tabular">{percent(values[name])}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full", name === picked ? "bg-primary" : "bg-primary/35")}
              style={{ width: `${values[name] * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function classifyResult(body: Body, { request }: AfterContext) {
  if (body.refused) return <Note tone="warn">The classifier declined to answer. The call still succeeded, and may have been billed.</Note>;
  const probability = typeof body.probability === "number" ? body.probability : null;
  const score = typeof body.score === "number" ? body.score : null;
  const confidence = typeof body.confidence === "number" ? body.confidence : null;
  const probabilities = body.probabilities as Record<string, number> | null | undefined;
  const levels = (request?.levels as { label: string }[] | undefined)?.map((l) => l.label);
  if (probability === null && !body.choice) return null;
  return (
    <Section>
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="text-sm">{body.choice ? String(body.choice) : probability! >= 0.5 ? "yes" : "no"}</Badge>
        <span className="text-sm text-muted-foreground">
          {[
            probability !== null && `${percent(probability)} likely to hold`,
            score !== null && `${score.toFixed(2)} on a scale from 0 to 1`,
            confidence !== null && `${percent(confidence)} confident`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {(probability ?? score) !== null && (
        <div className="relative h-2 rounded-full bg-muted">
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary"
            style={{ left: `${(probability ?? score)! * 100}%` }}
          />
        </div>
      )}
      {probabilities && Object.keys(probabilities).length > 0 ? (
        <Probabilities values={probabilities} picked={body.choice as string | null} order={levels} />
      ) : (
        probability === null && <Note>This engine reports no probabilities. The decisions engines do.</Note>
      )}
    </Section>
  );
}
